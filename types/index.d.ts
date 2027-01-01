export type RoadmapStatus = 'todo' | 'running' | 'done' | 'failed' | 'blocked' | 'awaiting' | 'skipped' | 'moved'

export type RoadmapPriority = 'P0' | 'P1' | 'P2' | 'P3'

/** Who wrote an event: the person (pane buttons) or a worker (a Claude session, Codex, …). */
export type RoadmapOrigin = 'person' | 'agent'

/**
 * How a step's work must be reviewed before it counts as done.
 * `independence`: `any` reviewer; `other-session` — not the session that implemented it;
 * `cross-model` — a different model family from the implementer's (Claude implements → e.g. Codex
 * reviews, and the other way round). `mode` says what kind of review is asked for.
 */
export type RoadmapReviewPolicy = {
  required: boolean
  independence?: 'any' | 'other-session' | 'cross-model'
  mode?: 'standard' | 'adversarial'
}

export type RoadmapPlanStep = {
  id: string
  title: string
  /** Only the person closes it: a worker's `done` leaves it awaiting confirmation. */
  checkpoint?: boolean
  /** Step ids (same track) or `<track>/<id>` that must be done first. */
  blockedBy?: string[]
  /** Why this step exists: the problem it solves. */
  why?: string
  /** Its boundaries: what is in, and what must not be touched. */
  scope?: string
  /** How to tell it is finished: the done criteria. */
  doneWhen?: string
  /** How its work must be reviewed; absent, the track's default applies. */
  review?: RoadmapReviewPolicy
}

/**
 * One finding of a review: how it comes about, how likely that is, what it costs, and whether it blocks —
 * `blocks` says on what ground, or `no`. (`yes`: a review carried over from Codex, which names no ground.)
 */
export type RoadmapFinding = {
  title: string
  /** The concrete way to it: what has to happen, step by step, for it to go wrong. */
  scenario?: string
  likelihood?: 'high' | 'medium' | 'low'
  /** What it costs when it happens. */
  impact?: string
  blocks?: 'done-when' | 'regression' | 'real-use' | 'serious' | 'yes' | 'no'
}

/** One line of the shared journal: each is its own file, so sessions never overwrite each other. */
export type RoadmapEvent =
  /**
   * A setting for the whole roadmap, the person's word only. `secondModel: false` says no second model
   * family is at hand: a step that asks for a cross-model review takes a fresh chat's review instead, and
   * each such pass says so.
   */
  | {
      kind: 'setting'
      at: number
      session: string
      secondModel?: boolean
      /** The order of projects in the pane, by key, first first; the projects it leaves out follow. */
      projectOrder?: string[]
      origin?: RoadmapOrigin
    }
  /**
   * Which chat is a project's coordinator, the person's word only (from the pane): the one chat whose tool
   * writes the project's coordinator notes. `holder: null` takes the role away.
   */
  | { kind: 'coordinator'; at: number; session: string; project?: string; holder: string | null; origin?: RoadmapOrigin }
  /** The coordinator's notes: an entry added to the journal, a new "state now", or both. */
  | { kind: 'journal'; at: number; session: string; project?: string; entry?: string; state?: string; actor?: string }
  | {
      kind: 'plan'
      at: number
      session: string
      track: string
      title?: string
      phases: { name: string; steps: RoadmapPlanStep[] }[]
      /** The track's default review policy for its steps. */
      review?: RoadmapReviewPolicy
      actor?: string
      /** The project (its main repository's folder) the plan was laid out from; the first one sets the track's. */
      project?: string
    }
  /** A review of a step's work, written by the reviewer (its own session and actor). */
  | {
      kind: 'review'
      at: number
      session: string
      track: string
      id: string
      actor: string
      verdict: 'pass' | 'findings' | 'fail'
      evidence?: string
      note?: string
      /**
       * How `actor` was established: `claude-code` (the mod's own tool), `process` (the CLI found the
       * nearest Codex or Claude process above it), `codex-sandbox` (inside Codex's sandbox, where the
       * process tree cannot be read) or `declared` (`--actor` / $ROADMAP_ACTOR, nothing behind it — never
       * counts as a cross-model review).
       */
      via?: string
      /** What the reviewer says it did — declared, never verified: the kind of review it ran, … */
      mode?: 'standard' | 'adversarial'
      /** … whether it came fresh, without the implementation's context (a fork carries that context), … */
      fresh?: boolean
      /** … and whether it ran tests or mutations rather than only reading the code. */
      ranTests?: boolean
      /** How many follow-up steps this review filed (its findings set aside for the person). */
      followUps?: number
      /** Its findings, each with its scenario, likelihood, impact and whether it blocks. */
      findings?: RoadmapFinding[]
    }
  | {
      kind: 'step'
      at: number
      session: string
      track: string
      id: string
      status: RoadmapStatus
      note?: string
      evidence?: string
      /** Why a step is skipped or moved: required with `skipped` and `moved`. */
      reason?: string
      /** With `moved`: the step (`<track>/<id>`) its obligation now lives in. */
      movedTo?: string
      origin?: RoadmapOrigin
      actor?: string
    }
  | { kind: 'session'; at: number; session: string; title: string; track?: string; actor?: string; project?: string }
  /**
   * Evidence or a note added to a step's history, with no status: it changes neither the status nor the
   * review state (a PR merged after the work was reviewed, say). Kept with every other piece of evidence.
   */
  | {
      kind: 'note'
      at: number
      session: string
      track: string
      id: string
      evidence?: string
      note?: string
      origin?: RoadmapOrigin
      actor?: string
    }
  | {
      kind: 'agent'
      at: number
      session: string
      agentId: string
      description: string
      type: string
      track?: string
      step?: string
    }
  | { kind: 'agent-end'; at: number; session: string; agentId: string; status: RoadmapStatus }
  /**
   * A step taken out of where it lies (the backlog, usually) into another track: it becomes the step `to`
   * (`<track>/<id>`, laid by an `add` written with it), keeping its history, notes, reviews and priority. The
   * old ref still answers and points there; what waited on it waits on `to`. No arrow, nothing to confirm.
   */
  | {
      kind: 'take'
      at: number
      session: string
      track: string
      id: string
      to: string
      origin?: RoadmapOrigin
      actor?: string
    }
  /**
   * One step added to a track that exists — by the person from the pane, or by an agent (`add`, a
   * follow-up) — with as much of its brief as a plan gives. Laid over every plan, so a re-laid track keeps it.
   */
  | {
      kind: 'add'
      at: number
      session: string
      track: string
      id: string
      title: string
      phase?: string
      checkpoint?: boolean
      /** Step ids (same track) or `<track>/<id>` that must be done first. */
      blockedBy?: string[]
      why?: string
      scope?: string
      doneWhen?: string
      review?: RoadmapReviewPolicy
      origin?: RoadmapOrigin
    }
  /**
   * A change to one step: its title or brief (each field the latest word wins, a plan's included; an
   * empty `blockedBy` clears it), or its removal.
   */
  | {
      kind: 'edit'
      at: number
      session: string
      track: string
      id: string
      title?: string
      why?: string
      scope?: string
      doneWhen?: string
      blockedBy?: string[]
      /**
       * The step's review policy. An agent's may only raise it (a floor, as a plan's); the person's sets it
       * as said — lowering included — and stands until the person's next word.
       */
      review?: RoadmapReviewPolicy
      /** Why the policy changed: the person gives one when lowering it. */
      reason?: string
      removed?: boolean
      origin?: RoadmapOrigin
    }
  /**
   * Planning, not execution: a priority (`null` clears it) and/or the backlog flag. Per field the
   * person's latest word wins; an agent's applies only where the person has said nothing.
   */
  | {
      kind: 'triage'
      at: number
      session: string
      track: string
      /** Absent: the whole track. */
      id?: string
      priority?: RoadmapPriority | null
      backlog?: boolean
      /** One step's label in the project's backlog, a topic (`null` clears it: the track's name shows). */
      label?: string | null
      /**
       * A whole track put on hold until a condition (one sentence: when to resume), or resumed (null).
       * Planned and wanted, but waiting on purpose; per field, like the backlog flag.
       */
      hold?: string | null
      /** A whole track archived (true) or brought back (false). The person's word only. */
      archived?: boolean
      /**
       * A whole track declared done by the person (true), even with steps left open, or no longer (false).
       * The person's word only; it comes with `archived: true`, so the track leaves the list as done.
       */
      done?: boolean
      /** A whole track's place in the list, set by the person: tracks sort by it, lowest first. */
      rank?: number
      /**
       * With `track: '*'`: an order for these tracks, first first. An agent's is a proposal that waits for
       * the person; the person's word puts them in that order among the places they hold (an empty list
       * rejects the proposal).
       */
      order?: string[]
      /** A whole track put in a project (its key), or taken out of any (null). The person's word only. */
      project?: string | null
      origin?: RoadmapOrigin
    }

/** A session's live file, rewritten while it works: what it and its agents do right now. */
export type RoadmapLive = {
  session: string
  title: string
  track?: string
  /** What the main loop does now: its last tool call, shortened. */
  activity?: string
  /** The item this chat holds: `<track>/<id>` (or a bare track). */
  focus?: string
  /** The project this session works in. */
  project?: string
  at: number
  agents: { agentId: string; activity?: string; tools: number }[]
}

export type RoadmapStep = {
  track: string
  id: string
  title: string
  phase: string
  status: RoadmapStatus
  startedAt?: number
  endedAt?: number
  note?: string
  evidence?: string
  checkpoint: boolean
  blockedBy: string[]
  /**
   * Every piece of evidence and every note the step was given, oldest first — with a status report, or on
   * its own (a `note` event, `status` absent). `evidence` and `note` above are the latest of them.
   */
  history?: { at: number; by: string; status?: RoadmapStatus; evidence?: string; note?: string }[]
  /** Who last moved it: a session title, `you`, or an actor. */
  lastBy?: string
  lastAt?: number
  agents: string[]
  /** Set on a step the person added; an agent may refine it, the mark stays. */
  addedBy?: 'you'
  /** Why it was skipped (with `skipped`, or with `awaiting` when a worker proposes a skip). */
  skipReason?: string
  /** What an `awaiting` step waits for the person to confirm. */
  proposed?: 'done' | 'skipped' | 'moved'
  /** With `moved` (or a proposed move): the step its obligation was handed to, and why. */
  movedTo?: string
  moveReason?: string
  /** Where the obligation ends up after a chain of moves; absent when the chain is broken or loops. */
  movedFinal?: string
  /** Why a proposed move cannot be confirmed as it stands (its target is gone, or it would loop). */
  moveProblem?: string
  /** Steps whose obligation was moved here (directly or through a chain): this step answers for them. */
  carries?: string[]
  /** When the last step it waited on closed: it was free to start from then. Computed; open steps only. */
  unblockedAt?: number
  /** Running, but nobody has been on it for a while: probably abandoned. Computed, never written. */
  stale?: boolean
  /**
   * Open steps waiting on this one, directly or down the chain (across tracks, and through moves: a
   * step moved here passes on its dependents). Computed; absent on a step that is not open.
   */
  unblocks?: number
  /** The review policy in force (the step's, else its track's). */
  review?: RoadmapReviewPolicy
  /** Who implemented it: the last worker that started or finished it. */
  implementer?: { actor: string; session: string }
  /** Reviews recorded since the current attempt started, oldest first. */
  reviews: RoadmapReview[]
  /** Every review recorded for this step, across attempts, oldest first: its review rounds. Only `reviews` count. */
  reviewRounds?: RoadmapReview[]
  /** `satisfied` once a qualifying review passed; `missing` while one is owed; `failed` after a qualifying fail. */
  reviewState?: 'satisfied' | 'missing' | 'failed' | 'reviewed'
  /**
   * The qualifying review that passed, if one did. Under a cross-model policy a pass is `reviewed`, not
   * `satisfied`: no agent on this machine can prove which model wrote a review, so the person confirms.
   */
  passedReview?: RoadmapReview
  /** `you` when the policy in force is the person's own word (set in the pane), which agents cannot change. */
  reviewSetBy?: 'you'
  /**
   * The person lowered the policy below what the plan and agents asked for: what it would be, what it is,
   * when and why. Shown for as long as the lower policy is in force, a closed step included.
   */
  lowered?: { from: RoadmapReviewPolicy; to: RoadmapReviewPolicy; at: number; reason?: string }
  /** Every change of the step's policy by an edit, oldest first: who, when, to what, why. */
  policyLog?: { at: number; by: string; to: RoadmapReviewPolicy; reason?: string; person: boolean }[]
  /** The review that let it pass was `findings`: its fixes have not been reviewed again. */
  findingsOpen?: boolean
  /** Awaiting because the review its policy requires is still missing (not because of a checkpoint). */
  reviewPending?: boolean
  /** When a worker last reported it done, if no running has reopened it since: the work a review reviews. */
  reportedAt?: number
  /** Why this step exists: the problem it solves. */
  why?: string
  /** Its boundaries: what is in, and what must not be touched. */
  scope?: string
  /** How to tell it is finished: the done criteria. */
  doneWhen?: string
  priority?: RoadmapPriority
  /** Set aside: kept with its status, left out of the track's progress until restored. */
  backlog: boolean
  /** Its label in the project's backlog, if one was given; else the track's name stands for it. */
  label?: string
  /** `you` when the person set the priority or backlog, else the agent session that did. */
  triagedBy?: string
}

export type RoadmapTrack = {
  name: string
  title: string
  phases: { name: string; stepIds: string[] }[]
  steps: RoadmapStep[]
  createdAt: number
  updatedAt: number
  priority?: RoadmapPriority
  /** The whole track set aside: out of the main list, the status line and next work. */
  backlog: boolean
  /** On hold: wanted, but waiting on purpose until this condition (one sentence). Out of next work. */
  hold?: string
  /** Archived by the person: hidden everywhere but the Backlog tab and history, restorable. */
  archived: boolean
  /** The person declared it done, whatever its steps say (see `trackDone`). */
  doneByPerson?: boolean
  /** Its place in the list: where the person put it, else when it was created. Lowest first. */
  rank: number
  triagedBy?: string
  /** The step to pick up next: open, not waiting on anything, nobody on it — most urgent, then most unblocking. */
  next?: string
  /** The longest chain of open steps that starts in this track, in steps (never days). */
  longest?: number
  /** The default review policy for the track's steps. */
  review?: RoadmapReviewPolicy
  /**
   * The project the track belongs to: a key (the main repository's folder; worktrees share it). Absent
   * when nobody can tell; such a track shows in every project.
   */
  project?: string
  /** Who decided it: the person, the first plan, or inferred from the chats that worked on it. */
  projectBy?: 'you' | 'plan' | 'inferred'
}

export type RoadmapReview = {
  actor: string
  session: string
  /** Counted for a cross-model policy only because the person said no second model was at hand then. */
  noSecondModel?: boolean
  verdict: 'pass' | 'findings' | 'fail'
  at: number
  evidence?: string
  note?: string
  via?: string
  mode?: 'standard' | 'adversarial'
  fresh?: boolean
  ranTests?: boolean
  followUps?: number
  findings?: RoadmapFinding[]
}

export type RoadmapSession = {
  id: string
  title: string
  actor: string
  track?: string
  startedAt: number
  lastAt: number
  isLive: boolean
  activity?: string
  /** The item this live chat holds, `<track>/<id>`. */
  focus?: string
  /** The project this session works in. */
  project?: string
  /** The project it worked in when it started: where its start belongs in history. */
  startProject?: string
}

export type RoadmapAgent = {
  id: string
  session: string
  description: string
  type: string
  track?: string
  step?: string
  status: RoadmapStatus
  startedAt: number
  endedAt?: number
  activity?: string
  tools: number
  /** The project its session worked in when it started. */
  project?: string
}

export type RoadmapProject = {
  /** The main repository's folder (worktrees share it), or the working folder outside git. */
  key: string
  /** Its folder's name, made unique among the projects shown. */
  name: string
  /** Tracks that belong to it (archived ones not counted). */
  tracks: number
  /** Its archived tracks. */
  archived: number
  /** When anything last happened in it: a chat working there, a step moving, a track laid out. */
  lastAt: number
}

/** A project's coordinator and its notes. */
export type RoadmapNotes = {
  /** The chat that holds the role now. */
  holder?: { session: string; title: string; at: number }
  /** How things stand, overwritten as they change. */
  state?: { text: string; at: number; by: string }
  /** The journal, newest first. */
  entries: { at: number; by: string; text: string }[]
}

export type RoadmapBoard = {
  tracks: RoadmapTrack[]
  sessions: RoadmapSession[]
  agents: RoadmapAgent[]
  /** Every project known from tracks and sessions, by name. */
  projects: RoadmapProject[]
  /** On a board narrowed to one project: each track left out, by name → its project's name. */
  elsewhere?: Record<string, string>
  /** The project a narrowed board shows (absent: every project). */
  scope?: string
  /** The person's word that no second model is at hand (absent: one is). */
  secondModel?: { off: boolean; at: number }
  /** The person's order of projects, by key (absent: none set). */
  projectOrder?: string[]
  /** Steps taken into another track, by old ref (`<track>/<id>`) → where each is now. */
  taken?: Record<string, string>
  /** Coordinator notes, by project key (absent: none). */
  notes?: Record<string, RoadmapNotes>
  /** An agent's proposed order of tracks, waiting for the person. */
  proposedOrder?: { tracks: string[]; by: string; at: number }
  at: number
}

export type RoadmapWindow = '1h' | '24h' | '7d' | 'all'

declare module 'claude-code' {
  interface PluginState {
    roadmap: {
      /** Bumped at each fold so the pane and the band draw again; the board itself stays in the module's memory. */
      board: number
      window: RoadmapWindow
      collapsed: string[]
      view: 'tracks' | 'days'
      expanded: string[]
      paneOpen: boolean
      band: boolean
      tz: number
      /** `<track>/<id>` of the step whose title is being edited, or ''. */
      editing: string
      /** The item this chat holds, `<track>/<id>`, or ''. */
      focus: string
      /** Phases this chat opened or closed by hand, `<track>::<phase>` → open; others follow the default. */
      phaseOpen: Record<string, boolean>
      /** The plugin's code on disk changed since this chat loaded it: a restart loads the new one. */
      outdated: boolean
      /** Which project the pane shows: '' this chat's own, '*' every project, or a project's key. */
      project: string
      /** The track the Chains tab shows in this chat ('' : this chat's own). */
      chainTrack: string
      /** Whether the Chains tab shows the finished steps it would otherwise fold away. */
      chainDone: boolean
      /** What the Tracks view searches for in this chat ('' : no search). */
      search: string
      /** Focus shows what matters now; Full shows every view and control. */
      mode: string
      /** How Full orders the tracks: 'manual' (where the person put them) or 'priority'. */
      sort: string
      /** What the list shows in Full: 'list', 'days' or 'chains'. */
      shape: string
      /** Whether Working now is open. */
      liveOpen: boolean
      /** Backlog groups opened by hand, track → open. */
      blOpen: Record<string, boolean>
      /** The label the Backlog tab is narrowed to ('' : every label). */
      blLabel: string
      /** The person put away the hint that no second model was found. */
      hintDismissed: boolean
    }
  }
}
