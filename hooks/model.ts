import type {
  RoadmapFinding,
  RoadmapNotes,
  RoadmapReview,
  RoadmapReviewPolicy,
  RoadmapPriority,
  RoadmapAgent,
  RoadmapOrigin,
  RoadmapProject,
  RoadmapBoard,
  RoadmapEvent,
  RoadmapLive,
  RoadmapSession,
  RoadmapStatus,
  RoadmapStep,
  RoadmapTrack,
  RoadmapWindow,
} from '../types'

export const STATUSES: RoadmapStatus[] = ['todo', 'running', 'done', 'failed', 'blocked', 'awaiting', 'skipped', 'moved']
/** A live file older than this is a session that stopped working. */
export const LIVE_MS = 20_000
/** A running step nobody has touched or held for this long is flagged as probably abandoned. */
export const STALE_MS = 2 * 3_600_000

export function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

/**
 * A step reference: `api/2.1`, `#api/2.1`, or `2.1` inside `fallbackTrack`
 * (else the one track holding that id).
 */
export function parseRef(
  ref: string,
  tracks: RoadmapTrack[],
  fallbackTrack?: string,
): { track: string; id: string } | undefined {
  const clean = ref.trim().replace(/^#/, '')
  const slash = clean.indexOf('/')
  if (slash > 0) {
    const track = slug(clean.slice(0, slash))
    const id = clean.slice(slash + 1)
    return track && id ? { track, id } : undefined
  }
  if (!clean) return undefined
  if (fallbackTrack) {
    const own = tracks.find(t => t.name === fallbackTrack)
    if (!own || own.steps.some(s => s.id === clean)) return { track: fallbackTrack, id: clean }
  }
  const holders = tracks.filter(t => t.steps.some(s => s.id === clean))
  return holders.length === 1 && holders[0] ? { track: holders[0].name, id: clean } : undefined
}

/**
 * A step reference as `parseRef` reads it, followed to where the step is now when it was taken into another
 * track: an old ref keeps working, for agents and the CLI alike.
 */
export function resolveRef(
  board: Pick<RoadmapBoard, 'tracks' | 'taken'>,
  ref: string,
  fallbackTrack?: string,
): { track: string; id: string; from?: string } | undefined {
  const taken = board.taken ?? {}
  const clean = ref.trim().replace(/^#/, '')
  const r = parseRef(clean, board.tracks, fallbackTrack)
  const candidates = [r ? `${r.track}/${r.id}` : '', clean.includes('/') ? '' : fallbackTrack ? `${fallbackTrack}/${clean}` : ''].filter(Boolean)
  for (const k of candidates) {
    const to = taken[k]
    if (to && !board.tracks.find(t => t.name === k.slice(0, k.indexOf('/')))?.steps.some(s => s.id === k.slice(k.indexOf('/') + 1))) {
      return { track: to.slice(0, to.indexOf('/')), id: to.slice(to.indexOf('/') + 1), from: k }
    }
  }
  return r
}

/** The first `#track/id` or `#id` in an agent's description that names a known step. */
export function refInText(
  text: string,
  tracks: RoadmapTrack[],
  fallbackTrack?: string,
): { track: string; id: string } | undefined {
  for (const m of text.matchAll(/#([\w.-]+(?:\/[\w.-]+)?)/g)) {
    const ref = parseRef(m[1] ?? '', tracks, fallbackTrack)
    const track = ref && tracks.find(t => t.name === ref.track)
    if (ref && track?.steps.some(s => s.id === ref.id)) return ref
  }
  return undefined
}

/**
 * Folds the journal into the board. Order-agnostic: events are sorted by time,
 * the latest plan of a track lays it out, the latest word on a step wins
 * (an explicit mark or an agent's start/end), duplicates change nothing.
 */
const KIND_ORDER: string[] = ['setting', 'coordinator', 'journal', 'session', 'plan', 'add', 'take', 'edit', 'agent', 'agent-end', 'step', 'note', 'triage', 'review']
const STATUS_ORDER: string[] = ['todo', 'running', 'blocked', 'failed', 'skipped', 'moved', 'done']

/**
 * A folder that is no project: one an assistant keeps for itself (a spare folder a chat waits in before it
 * gets its own, Codex's chat folders, the roadmap's), a chat's scratchpad or anything else under the system's
 * temporary folders. A chat there still works on its track, but what it said about where counts as said
 * nowhere. (A worktree is no project of its own either: it is found as its main repository.)
 */
export function transientProject(key: string): boolean {
  return (
    /[\\/]\.(?:claude|codex)(?:[\\/]|$)/.test(key) ||
    /[\\/]Documents[\\/]Codex[\\/]\d{4}-\d{2}-\d{2}(?:[\\/]|$)/.test(key) ||
    /^(?:\/private)?\/(?:tmp|var\/folders)(?:\/|$)/.test(key)
  )
}

export function fold(allEvents: RoadmapEvent[], allLives: RoadmapLive[], now: number): RoadmapBoard {
  // A project word naming a passing folder is dropped, a track placed there by hand included: the place it
  // had before stands.
  const passing = (p: unknown): p is string => typeof p === 'string' && transientProject(p)
  const events = allEvents.map(e => ('project' in e && passing(e.project) ? ({ ...e, project: undefined } as RoadmapEvent) : e))
  const lives = allLives.map(l => (passing(l.project) ? { ...l, project: undefined } : l))
  // Time first; events of the same millisecond in a fixed order — by kind (a plan before the work on
  // it, an agent's start before its end), step reports in the order work goes (running before done),
  // then by content — so the board never depends on the order files happened to be read in.
  const inOrder = [...events]
    .map(e => ({ e, r: KIND_ORDER.indexOf(e.kind) * 10 + (e.kind === 'step' ? STATUS_ORDER.indexOf(e.status) : 0), k: JSON.stringify(e) }))
    .sort((a, b) => a.e.at - b.e.at || a.r - b.r || (a.k < b.k ? -1 : a.k > b.k ? 1 : 0))
    .map(x => x.e)
  const { sorted, follow, taken } = takeOver(inOrder)
  const tracks = new Map<string, RoadmapTrack>()
  const sessions = new Map<string, RoadmapSession>()
  const agents = new Map<string, RoadmapAgent>()
  // The person's word on a second model, in time order: whether one was at hand at a given moment.
  const secondWords = sorted.filter((e): e is Extract<RoadmapEvent, { kind: 'setting' }> => e.kind === 'setting' && e.origin === 'person' && typeof e.secondModel === 'boolean')
  const secondOff = (at: number) => {
    const w = [...secondWords].reverse().find(x => x.at <= at)
    return w?.secondModel === false
  }
  const lastSecond = secondWords[secondWords.length - 1]
  type Word = {
    at: number
    status: RoadmapStatus
    note?: string
    evidence?: string
    reason?: string
    movedTo?: string
    startedAt?: number
    origin: RoadmapOrigin
    by?: string
    actor?: string
    session?: string
  }
  const reviews = new Map<string, RoadmapReview[]>()
  // The strictest review policy each step has ever been under (its own or its track's), by
  // track/id: it outlives the step leaving a plan, so dropping and re-adding an id cannot shed it.
  const floors = new Map<string, RoadmapReviewPolicy>()
  // The person's own word on a step's policy (an edit from the pane): it sets the policy as said, lowering
  // included, and stands until the person's next word. Every edit of a policy is kept as its history.
  const setPolicy = new Map<string, { at: number; policy: RoadmapReviewPolicy; reason?: string }>()
  const policyLogs = new Map<string, NonNullable<RoadmapStep['policyLog']>>()
  const words = new Map<string, Word[]>()
  // Evidence and notes given with no status: history only, never a status or a review state.
  const notes = new Map<string, { at: number; by: string; evidence?: string; note?: string }[]>()
  // Where each session said it works, and when: from its session events and its live files. A session can
  // move between repositories, so its project is a timeline, read at the moment that matters.
  const declared = new Map<string, { at: number; project: string }[]>()
  const declare = (session: string, at: number, project: string | undefined) => {
    if (!project) return
    declared.set(session, [...(declared.get(session) ?? []), { at, project }])
  }
  for (const e of events) if (e.kind === 'session') declare(e.session, e.at, e.project)
  for (const l of lives) declare(l.session, l.at, l.project)
  for (const list of declared.values()) list.sort((a, b) => a.at - b.at || (a.project < b.project ? -1 : a.project > b.project ? 1 : 0))
  /** The project a session worked in at `at`: its latest word by then, else its first (an event can precede its session's first word by a moment). */
  const projectAt = (session: string, at: number): string | undefined => {
    const list = declared.get(session)
    if (!list?.length) return undefined
    return [...list].reverse().find(d => d.at <= at)?.project ?? list[0]!.project
  }
  const key = (track: string, id: string) => `${track}/${id}`

  const touch = (session: string, at: number) => {
    const s = sessions.get(session)
    if (s) s.lastAt = Math.max(s.lastAt, at)
    else
      sessions.set(session, {
        id: session,
        title: session.slice(0, 8),
        actor: 'claude',
        startedAt: at,
        lastAt: at,
        isLive: false,
      })
  }
  const say = (track: string, id: string, word: Word) => {
    const k = key(track, id)
    words.set(k, [...(words.get(k) ?? []), word])
  }

  for (const e of sorted) {
    touch(e.session, e.at)
    if (e.kind === 'plan') {
      const old = tracks.get(e.track)
      const phases = e.phases.map(p => ({ name: p.name, stepIds: p.steps.map(s => s.id) }))
      const laid = new Map(e.phases.flatMap(p => p.steps.map(s => [s.id, { ...s, phase: p.name }] as const)))
      const trackReview = stricter(policyOf(e.review), old?.review)
      // A plan (an agent's) can raise a step's review policy, never lower it: what this plan puts in
      // force (the step's own, else the track's) is held to the strictest the step was ever under.
      const reviewOf = (id: string, own: RoadmapReviewPolicy | undefined) => {
        const k = key(e.track, id)
        const floor = floors.get(k)
        const effective = stricter(own ?? trackReview, floor)
        if (effective) floors.set(k, effective)
        return same(effective, own ?? trackReview) ? own : effective
      }
      const steps: RoadmapStep[] = [...laid].map(([id, t]) => ({
        track: e.track,
        id,
        title: t.title,
        phase: t.phase,
        status: 'todo',
        checkpoint: t.checkpoint === true,
        blockedBy: (t.blockedBy ?? []).map(r => (r.includes('/') ? r.replace(/^#/, '') : `${e.track}/${r}`)),
        why: t.why,
        scope: t.scope,
        doneWhen: t.doneWhen,
        // A re-laid step that omits `review` keeps its own; the floor above keeps the rest.
        review: reviewOf(id, policyOf(t.review) ?? old?.steps.find(x => x.id === id)?.review),
        reviews: [],
        agents: [],
        backlog: false,
      }))
      tracks.set(e.track, {
        name: e.track,
        title: e.title ?? old?.title ?? e.track,
        phases,
        steps,
        createdAt: old?.createdAt ?? e.at,
        updatedAt: e.at,
        backlog: false,
        archived: false,
        rank: old?.createdAt ?? e.at,
        review: trackReview,
        // The plan that creates a track sets its project. A later plan, from wherever, never does — not
        // even for a track laid out before projects existed: that one takes its chats' project instead.
        project: old ? old.project : e.project,
        projectBy: old ? old.projectBy : e.project ? 'plan' : undefined,
      })
      const s = sessions.get(e.session)
      if (s) s.track = e.track
    } else if (e.kind === 'step') {
      const s = sessions.get(e.session)
      const origin = e.origin ?? 'agent'
      say(e.track, e.id, {
        at: e.at,
        status: e.status,
        note: e.note,
        evidence: e.evidence,
        reason: e.reason,
        movedTo: e.movedTo ? (e.movedTo.includes('/') ? e.movedTo.replace(/^#/, '') : `${e.track}/${e.movedTo}`) : undefined,
        origin,
        by: origin === 'person' ? 'you' : (s?.title ?? e.actor),
        actor: e.actor ?? s?.actor,
        session: e.session,
      })
      if (s && origin !== 'person') s.track = e.track
    } else if (e.kind === 'add' && e.review) {
      // An added step's review policy is a floor too: a later plan can raise it, never lower it.
      const k = key(e.track, e.id)
      const floor = stricter(policyOf(e.review), floors.get(k))
      if (floor) floors.set(k, floor)
    } else if (e.kind === 'note') {
      const k = key(e.track, e.id)
      const evidence = typeof e.evidence === 'string' && e.evidence.trim() ? e.evidence.trim() : undefined
      const note = typeof e.note === 'string' && e.note.trim() ? e.note.trim() : undefined
      if (evidence || note) {
        const by = e.origin === 'person' ? 'you' : (sessions.get(e.session)?.title ?? e.actor ?? e.session.slice(0, 8))
        notes.set(k, [...(notes.get(k) ?? []), { at: e.at, by, evidence, note }])
      }
    } else if (e.kind === 'edit' && e.review) {
      const k = key(e.track, e.id)
      const policy = policyOf(e.review)
      if (policy) {
        const person = e.origin === 'person'
        const reason = typeof e.reason === 'string' && e.reason.trim() ? e.reason.trim() : undefined
        // An agent's edit raises, as a plan does; the person's sets the policy as said.
        if (person) setPolicy.set(k, { at: e.at, policy, reason })
        else {
          const floor = stricter(policy, floors.get(k))
          if (floor) floors.set(k, floor)
        }
        const by = person ? 'you' : (sessions.get(e.session)?.title ?? e.session.slice(0, 8))
        policyLogs.set(k, [...(policyLogs.get(k) ?? []), { at: e.at, by, to: policy, reason, person }])
      }
    } else if (e.kind === 'session') {
      const s = sessions.get(e.session)
      if (s) {
        s.title = e.title
        s.actor = e.actor ?? s.actor
        s.track = e.track ?? s.track
        s.startedAt = Math.min(s.startedAt, e.at)
      }
    } else if (e.kind === 'agent') {
      if (!agents.has(e.agentId)) {
        agents.set(e.agentId, {
          id: e.agentId,
          session: e.session,
          description: e.description,
          type: e.type,
          track: e.track,
          step: e.step,
          status: 'running',
          startedAt: e.at,
          tools: 0,
        })
        if (e.track && e.step) {
          say(e.track, e.step, { at: e.at, status: 'running', startedAt: e.at, origin: 'agent', by: e.description, actor: 'claude', session: e.session })
        }
      }
    } else if (e.kind === 'review') {
      const k = key(e.track, e.id)
      reviews.set(k, [
        ...(reviews.get(k) ?? []),
        {
          actor: e.actor,
          session: e.session,
          verdict: e.verdict,
          at: e.at,
          evidence: e.evidence,
          note: e.note,
          via: e.via,
          mode: e.mode === 'adversarial' || e.mode === 'standard' ? e.mode : undefined,
          fresh: typeof e.fresh === 'boolean' ? e.fresh : undefined,
          ranTests: typeof e.ranTests === 'boolean' ? e.ranTests : undefined,
          followUps: typeof e.followUps === 'number' && e.followUps > 0 ? e.followUps : undefined,
          findings: Array.isArray(e.findings) ? e.findings.filter(f => f && typeof f.title === 'string') : undefined,
        },
      ])
    } else if (e.kind === 'agent-end') {
      const a = agents.get(e.agentId)
      if (a && a.status === 'running') {
        a.status = e.status
        a.endedAt = e.at
      }
    }
  }

  // An agent's end speaks for its step once every agent on that step has ended.
  for (const a of agents.values()) {
    if (!a.track || !a.step || a.status === 'running') continue
    const peers = [...agents.values()].filter(p => p.track === a.track && p.step === a.step)
    if (peers.some(p => p.status === 'running')) continue
    const last = Math.max(...peers.map(p => p.endedAt ?? 0))
    if (a.endedAt !== last) continue
    const failed = peers.some(p => p.status === 'failed')
    say(a.track, a.step, { at: last, status: failed ? 'failed' : 'done', origin: 'agent', by: a.description, actor: 'claude', session: a.session })
  }

  layOverPersonEdits(tracks, sorted)
  // A step that waited on one taken elsewhere waits on it where it is now.
  for (const t of tracks.values()) for (const s of t.steps) s.blockedBy = [...new Set(s.blockedBy.map(follow))]
  applyTriage(tracks, sorted, sessions)
  inferProjects(tracks, sorted, projectAt)

  // Moves the person confirmed (a step's last word is the person's `moved`), each followed to where the
  // obligation ends up. A broken or looping chain ends nowhere: nothing it was meant to satisfy is.
  const exists = new Set([...tracks.values()].flatMap(t => t.steps.map(s => key(t.name, s.id))))
  // A confirmed move stands until the person's own word changes it: a worker's later report (a done, an
  // agent's end) cannot undo it — the work is owed elsewhere now.
  const moves = new Map<string, string>()
  for (const [k, list] of words) {
    let to: string | undefined
    for (const w of [...list].sort((a, b) => a.at - b.at)) {
      if (w.origin !== 'person' || (w.status === 'moved' && !w.movedTo)) continue
      to = w.status === 'moved' ? w.movedTo : undefined
    }
    if (to) moves.set(k, to)
  }
  const finalOf = (k: string): string | undefined => {
    const seen = new Set([k])
    let at = moves.get(k)
    while (at !== undefined) {
      if (seen.has(at) || !exists.has(at)) return undefined
      seen.add(at)
      const next = moves.get(at)
      if (next === undefined) return at
      at = next
    }
    return undefined
  }
  // The obligation travels with its review policy: a target answers for the strictest policy of every
  // step moved onto it, so moving work is no way around its review.
  const policyIn = new Map<string, RoadmapReviewPolicy | undefined>()
  for (const t of tracks.values()) {
    for (const s of t.steps) policyIn.set(key(t.name, s.id), stricter(s.review ?? t.review, floors.get(key(t.name, s.id))))
  }
  const carried = new Map<string, { from: string[]; policy?: RoadmapReviewPolicy }>()
  for (const k of moves.keys()) {
    const end = finalOf(k)
    if (!end) continue
    const c = carried.get(end) ?? { from: [] }
    c.from.push(k)
    // A source that has since left the plan still hands on the strictest policy it was ever under.
    c.policy = stricter(stricter(policyIn.get(k), floors.get(k)), c.policy)
    carried.set(end, c)
  }

  for (const t of tracks.values()) {
    for (const step of t.steps) {
      const said = (words.get(key(t.name, step.id)) ?? []).sort((a, b) => a.at - b.at)
      step.agents = [...agents.values()].filter(a => a.track === t.name && a.step === step.id).map(a => a.id)
      // Plan vs execution: a worker reports, the person closes. A worker's `done` on a
      // checkpoint, or out of `failed`, waits for the person instead; so does any skip a worker
      // proposes, since leaving work out is a decision about scope.
      let status: RoadmapStatus = 'todo'
      let proposed: 'done' | 'skipped' | 'moved' | undefined
      let skipReason: string | undefined
      let move: { to: string; reason?: string } | undefined
      for (const w of said) {
        const worker = w.origin !== 'person'
        if (worker && status === 'moved') continue
        // Leaving work out, or handing it to another step, is a decision about scope: a worker proposes it.
        if (worker && (w.status === 'skipped' || (w.status === 'moved' && w.movedTo))) {
          status = 'awaiting'
          proposed = w.status
          skipReason = w.status === 'skipped' ? (w.reason ?? w.note) : undefined
          move = w.status === 'moved' ? { to: w.movedTo!, reason: w.reason ?? w.note } : undefined
          continue
        }
        if (w.status === 'moved' && !w.movedTo) continue
        const gated: boolean = worker && w.status === 'done' && (step.checkpoint || status === 'failed')
        status = gated ? 'awaiting' : w.status
        proposed = gated ? 'done' : undefined
        skipReason = w.status === 'skipped' ? (w.reason ?? w.note) : undefined
        move = w.status === 'moved' ? { to: w.movedTo!, reason: w.reason ?? w.note } : undefined
      }
      step.proposed = status === 'awaiting' ? proposed : undefined
      step.skipReason = skipReason
      step.movedTo = move?.to
      step.moveReason = move?.reason
      const k0 = key(t.name, step.id)
      step.movedFinal = status === 'moved' ? finalOf(k0) : undefined
      // A proposed move the person could not confirm as it stands: its target is gone, or following the
      // moves already confirmed from there leads back here.
      step.moveProblem = undefined
      if (status === 'awaiting' && proposed === 'moved' && move) {
        let at: string | undefined = move.to
        const seen = new Set<string>()
        while (at !== undefined && !step.moveProblem) {
          if (at === k0) step.moveProblem = `it would loop back here through ${move.to}`
          else if (!exists.has(at)) step.moveProblem = at === move.to ? `${move.to} no longer exists` : `the moves from ${move.to} end at ${at}, which no longer exists`
          else if (seen.has(at)) step.moveProblem = `the moves from ${move.to} go round in a loop`
          seen.add(at)
          at = moves.get(at)
        }
      }
      step.carries = carried.get(k0)?.from
      // Review: the policy in force, who implemented, which reviews count, and whether done may stand.
      // The floor applies however the step came to be — laid by a plan, brought back by an `add` or an
      // edit — so no route around a plan sheds the policy a step was under.
      step.review = stricter(stricter(step.review ?? t.review, floors.get(k0)), carried.get(k0)?.policy)
      // The person's own word sets it as said — no plan, agent or move raises it back. Where that is lower
      // than what the step would be under otherwise, it shows as lowered for as long as it stands.
      const set = setPolicy.get(k0)
      if (set) {
        const asked = step.review
        step.review = set.policy
        step.reviewSetBy = 'you'
        if (!same(stricter(asked, set.policy), set.policy)) step.lowered = { from: asked ?? { required: false }, to: set.policy, at: set.at, reason: set.reason }
      }
      step.policyLog = policyLogs.get(k0)
      const work = said.filter(w => w.origin !== 'person' && (w.status === 'running' || w.status === 'done'))
      const last = work[work.length - 1]
      step.implementer = last?.actor || last?.session ? { actor: last.actor ?? 'unknown', session: last.session ?? '' } : undefined
      // A review reviews the work last reported done: it counts only if written strictly after the
      // worker's latest done, and only while no running has reopened the work since. A new done (new
      // work) needs a new review; a review written before the work, or in the same millisecond, never counts.
      const lastRun = [...said].reverse().find(w => w.status === 'running')
      const lastDone = [...work].reverse().find(w => w.status === 'done')
      // A running in the same millisecond as the done may have reopened it: unsure, so no review counts.
      step.reportedAt = lastDone && lastDone.at > (lastRun?.at ?? Number.NEGATIVE_INFINITY) ? lastDone.at : undefined
      const since = step.reportedAt ?? Number.POSITIVE_INFINITY
      // Every round stays visible (a fail, the fixes, the next pass); only those after the latest done count.
      step.reviewRounds = [...(reviews.get(key(t.name, step.id)) ?? [])].sort((a, b) => a.at - b.at)
      step.reviews = step.reviewRounds.filter(r => r.at > since)
      if (step.review?.required) {
        // With no second model at hand (the person's word, at the time of the review), a cross-model policy
        // takes a fresh chat's review; such a pass says so wherever it shows.
        const counted = step.reviews.filter(r => {
          if (qualifies(step.review!, step.implementer, r)) return true
          if (step.review!.independence !== 'cross-model' || !secondOff(r.at)) return false
          if (!qualifies({ ...step.review!, independence: 'other-session' }, step.implementer, r)) return false
          r.noSecondModel = true
          return true
        })
        const latestAt = counted.length ? counted[counted.length - 1]!.at : undefined
        const latest = counted.filter(r => r.at === latestAt)
        // A cross-model pass is a report to the person, never a close: any process here can claim to
        // be another model (`codex sandbox` runs anything as Codex), so only the person's confirm closes it.
        step.reviewState = !latest.length
          ? 'missing'
          : latest.some(r => r.verdict === 'fail')
            ? 'failed'
            : step.review.independence === 'cross-model' && !latest.every(r => r.noSecondModel)
              ? 'reviewed'
              : 'satisfied'
        step.passedReview = step.reviewState === 'reviewed' || step.reviewState === 'satisfied' ? latest[latest.length - 1] : undefined
        // Passed with findings: whatever was fixed after it has not been reviewed again.
        step.findingsOpen = step.passedReview?.verdict === 'findings' || undefined
        // A worker's done waits for a qualifying review; the person's own done is final (an override).
        const doneWord = [...said].reverse().find(w => w.status === 'done')
        if (status === 'done' && doneWord && doneWord.origin !== 'person' && step.reviewState !== 'satisfied') {
          status = 'awaiting'
          step.proposed = 'done'
        }
        step.reviewPending = status === 'awaiting' && (step.reviewState === 'missing' || step.reviewState === 'failed') && step.proposed === 'done'
      }
      // Every piece of evidence and every note, from reports and on their own, oldest first: a later one
      // never overwrites an earlier one, and the latest is what the step shows.
      const history = [
        ...said.filter(w => w.evidence !== undefined || w.note !== undefined).map(w => ({ at: w.at, by: w.by ?? 'unknown', status: w.status, evidence: w.evidence, note: w.note })),
        ...(notes.get(k0) ?? []),
      ].sort((a, b) => a.at - b.at)
      step.history = history.length ? history : undefined
      step.note = [...history].reverse().find(w => w.note !== undefined)?.note
      step.evidence = [...history].reverse().find(w => w.evidence !== undefined)?.evidence
      const latest = said[said.length - 1]
      if (!latest) continue
      step.status = status
      step.lastBy = latest.by
      step.lastAt = latest.at
      const firstActive = said.find(w => w.status !== 'todo' && w.status !== 'blocked')
      step.startedAt = status === 'todo' ? undefined : (firstActive?.startedAt ?? firstActive?.at)
      step.endedAt = status === 'done' || status === 'failed' || status === 'skipped' || status === 'moved' ? latest.at : undefined
    }
  }

  // A step waiting on unfinished steps is blocked until they are done — or skipped: a step that
  // will not be done must not hold its dependents back for ever. A moved step is finished when the
  // step its obligation went to is: its dependents now wait on that one.
  const closed = new Set(
    [...tracks.values()].flatMap(t =>
      t.steps.filter(s => s.status === 'done' || s.status === 'skipped').map(s => key(t.name, s.id)),
    ),
  )
  const doneRefs = new Set([
    ...closed,
    ...[...tracks.values()].flatMap(t =>
      t.steps.filter(s => s.status === 'moved' && s.movedFinal && closed.has(s.movedFinal)).map(s => key(t.name, s.id)),
    ),
  ])
  for (const t of tracks.values()) {
    for (const step of t.steps) {
      if (step.status === 'todo' && step.blockedBy.some(r => !doneRefs.has(r))) step.status = 'blocked'
    }
  }
  // When a step that waited on others became free: the latest of their closings (a moved one closes when
  // the step carrying its obligation does).
  const byRef = new Map([...tracks.values()].flatMap(t => t.steps.map(s => [key(t.name, s.id), s] as const)))
  const closedAt = (r: string): number | undefined => {
    const s = byRef.get(r)
    if (!s || !doneRefs.has(r)) return undefined
    if (s.status !== 'moved') return s.endedAt
    const end = s.movedFinal ? byRef.get(s.movedFinal) : undefined
    return end?.endedAt === undefined ? undefined : Math.max(end.endedAt, s.endedAt ?? 0)
  }
  for (const step of byRef.values()) {
    if ((step.status !== 'todo' && step.status !== 'running') || !step.blockedBy.length) continue
    const ats = step.blockedBy.map(closedAt)
    if (ats.every((a): a is number => a !== undefined)) step.unblockedAt = Math.max(...ats)
  }

  for (const live of lives) {
    const isLive = now - live.at < LIVE_MS
    const s = sessions.get(live.session)
    if (s) {
      s.lastAt = Math.max(s.lastAt, live.at)
      s.isLive = isLive
      s.activity = isLive ? live.activity : undefined
      s.focus = isLive ? live.focus : undefined
      if (live.title) s.title = live.title
      s.track = s.track ?? live.track
    } else {
      sessions.set(live.session, {
        id: live.session,
        title: live.title || live.session.slice(0, 8),
        actor: 'claude',
        track: live.track,
        startedAt: live.at,
        lastAt: live.at,
        isLive,
        activity: isLive ? live.activity : undefined,
        focus: isLive ? live.focus : undefined,
      })
    }
    for (const seen of live.agents) {
      const a = agents.get(seen.agentId)
      if (a) {
        a.activity = seen.activity
        a.tools = Math.max(a.tools, seen.tools)
      }
    }
  }

  // A session works now where it said last (a live file or a session event, whichever is newer); an agent
  // stays with the project its session worked in when the agent started.
  for (const s of sessions.values()) {
    const list = declared.get(s.id)
    s.project = list?.length ? list[list.length - 1]!.project : undefined
    s.startProject = projectAt(s.id, s.startedAt)
  }
  for (const a of agents.values()) a.project = projectAt(a.session, a.startedAt)

  // Abandoned work: running, last moved a while ago, and nobody on it — no chat holding it recently
  // (a heartbeat naming it within the window, live or not) and no running agent tagged with it.
  for (const t of tracks.values()) {
    for (const step of t.steps) {
      if (step.status !== 'running' || now - (step.lastAt ?? now) < STALE_MS) continue
      const ref = `${t.name}/${step.id}`
      const held = lives.some(l => l.focus === ref && now - l.at < STALE_MS)
      const worked = [...agents.values()].some(a => a.status === 'running' && a.track === t.name && a.step === step.id)
      step.stale = !held && !worked
    }
  }

  chainsOf(tracks, sessions, agents)

  return {
    // Most important first (P0 … unprioritized), then the most recently moved.
    // One order everywhere, the same in every chat: where the person put a track, else when it was made.
    // Nothing an agent does (work, priority) moves it.
    tracks: [...tracks.values()].sort((a, b) => a.rank - b.rank || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
    sessions: [...sessions.values()].sort((a, b) => b.lastAt - a.lastAt),
    agents: [...agents.values()].sort((a, b) => b.startedAt - a.startedAt),
    projects: projectsOf([...tracks.values()], [...sessions.values()]),
    secondModel: lastSecond ? { off: lastSecond.secondModel === false, at: lastSecond.at } : undefined,
    taken: Object.keys(taken).length ? taken : undefined,
    projectOrder: [...sorted].reverse().find((e): e is Extract<RoadmapEvent, { kind: 'setting' }> => e.kind === 'setting' && e.origin === 'person' && Array.isArray(e.projectOrder))?.projectOrder,
    notes: notesOf(sorted, sessions),
    proposedOrder: proposedOrder(sorted, tracks, sessions),
    at: now,
  }
}

/** Each project's coordinator (the person's word) and notes, from events in time order. */
function notesOf(sorted: RoadmapEvent[], sessions: Map<string, RoadmapSession>): Record<string, RoadmapNotes> | undefined {
  const all = new Map<string, RoadmapNotes>()
  const at = (project: string) => all.get(project) ?? all.set(project, { entries: [] }).get(project)!
  const name = (id: string) => sessions.get(id)?.title || `chat ${id.slice(0, 8)}`
  const seen = new Set<string>()
  for (const e of sorted) {
    if ((e.kind !== 'coordinator' && e.kind !== 'journal') || !e.project) continue
    if (e.kind === 'coordinator') {
      if (e.origin !== 'person') continue
      at(e.project).holder = typeof e.holder === 'string' && e.holder ? { session: e.holder, title: name(e.holder), at: e.at } : undefined
      continue
    }
    // The same event read twice (a bundle and its loose file) is one entry.
    const same = JSON.stringify([e.at, e.session, e.project, e.entry, e.state])
    if (seen.has(same)) continue
    seen.add(same)
    if (typeof e.state === 'string' && e.state.trim()) at(e.project).state = { text: e.state, at: e.at, by: name(e.session) }
    if (typeof e.entry === 'string' && e.entry.trim()) at(e.project).entries.unshift({ at: e.at, by: name(e.session), text: e.entry })
  }
  return all.size ? Object.fromEntries(all) : undefined
}

/** The longest entry, "state now", and share of a new chat's context the coordinator notes may take. */
export const ENTRY_MAX = 1000
export const STATE_MAX = 1500
export const NOTES_CONTEXT_MAX = 6000

/** `2026-10-14 09:05`, in the reader's time. */
export function stamp(at: number, offsetMin: number): string {
  return new Date(at + offsetMin * 60_000).toISOString().slice(0, 16).replace('T', ' ')
}

/**
 * Notes as text: the state now, then the entries, newest first, as many as fit in `max` characters (one at
 * least), with how many older ones are left and how to read them.
 */
export function notesText(n: RoadmapNotes, opts: { tz: number; max?: number; skip?: number }): string {
  const skip = opts.skip ?? 0
  const lines: string[] = []
  if (n.state && !skip) lines.push(`State now (${stamp(n.state.at, opts.tz)}):\n${n.state.text}`)
  let size = lines.join('').length
  let shown = 0
  for (const e of n.entries.slice(skip)) {
    const line = `[${stamp(e.at, opts.tz)}] ${e.text}`
    if (shown && size + line.length > (opts.max ?? Infinity)) break
    lines.push(line)
    size += line.length
    shown++
  }
  const older = n.entries.length - skip - shown
  if (older > 0) lines.push(`… ${older} older ${older === 1 ? 'entry' : 'entries'}: roadmap notes with skip ${skip + shown}.`)
  return lines.length ? lines.join('\n\n') : skip ? 'No older entries.' : 'No entries yet.'
}

/**
 * What a chat is told of its project's coordinator notes: the coordinator gets them (state now and the
 * latest entries), any other chat one line that they exist.
 */
export function notesContext(board: RoadmapBoard, project: string | undefined, me: string, tz: number): string | undefined {
  const mine = heldNotes(board, project, me)
  if (mine) {
    return (
      `The person made this chat the coordinator of ${projectLabel(mine)}: you alone write its coordinator notes ` +
      '(roadmap notes: `entry` adds to the journal, `state` replaces "state now"). Keep them current, so a new chat can take over from them.\n\n' +
      notesText(board.notes![mine]!, { tz, max: NOTES_CONTEXT_MAX })
    )
  }
  const n = project ? board.notes?.[project] : undefined
  if (!n || (!n.state && !n.entries.length)) return undefined
  return `This project has coordinator notes${n.holder ? ` (kept by ${n.holder.title})` : ''}: read them with roadmap notes when you need them.`
}

/** The project whose coordinator `me` is: the one it works in first, else any other. */
export function heldNotes(board: RoadmapBoard, project: string | undefined, me: string): string | undefined {
  const held = Object.entries(board.notes ?? {}).filter(([, n]) => n.holder?.session === me).map(([k]) => k)
  return project && held.includes(project) ? project : held[0]
}

/**
 * Steps taken into another track (`take`): every event about an old ref is read as about where the step is
 * now — its history, notes, reviews and priority go with it — and the plans and adds of its old track no
 * longer lay it there. A backlog flag or label given before the take is spent by it: taking it is the word
 * to work on it. A take that would lead back to itself is ignored.
 */
function takeOver(inOrder: RoadmapEvent[]): { sorted: RoadmapEvent[]; follow: (ref: string) => string; taken: Record<string, string> } {
  const hops = new Map<string, { to: string; at: number }>()
  const walk = (k: string): { key: string; at: number } => {
    const seen = new Set<string>()
    let at = -Infinity
    while (hops.has(k) && !seen.has(k)) {
      seen.add(k)
      const h = hops.get(k)!
      at = Math.max(at, h.at)
      k = h.to
    }
    return { key: k, at }
  }
  for (const e of inOrder) {
    if (e.kind !== 'take' || typeof e.to !== 'string') continue
    const from = `${e.track}/${e.id}`
    const to = e.to.replace(/^#/, '')
    if (!to.includes('/') || to === from || hops.has(from) || walk(to).key === from) continue
    hops.set(from, { to, at: e.at })
  }
  const follow = (ref: string) => (hops.has(ref) ? walk(ref).key : ref)
  if (!hops.size) return { sorted: inOrder, follow, taken: {} }
  const sorted = inOrder.flatMap((e): RoadmapEvent[] => {
    if (e.kind === 'plan') {
      if (!e.phases.some(p => p.steps.some(x => hops.has(`${e.track}/${x.id}`)))) return [e]
      return [{ ...e, phases: e.phases.map(p => ({ ...p, steps: p.steps.filter(x => !hops.has(`${e.track}/${x.id}`)) })) }]
    }
    if (e.kind === 'agent') {
      if (!e.track || !e.step || !hops.has(`${e.track}/${e.step}`)) return [e]
      const w = walk(`${e.track}/${e.step}`).key
      return [{ ...e, track: w.slice(0, w.indexOf('/')), step: w.slice(w.indexOf('/') + 1) }]
    }
    if (e.kind === 'step' && e.movedTo) {
      const target = e.movedTo.includes('/') ? e.movedTo.replace(/^#/, '') : `${e.track}/${e.movedTo}`
      if (hops.has(target)) e = { ...e, movedTo: follow(target) }
    }
    if (e.kind !== 'step' && e.kind !== 'note' && e.kind !== 'review' && e.kind !== 'edit' && e.kind !== 'triage' && e.kind !== 'add') return [e]
    if (e.id === undefined || !hops.has(`${e.track}/${e.id}`)) return [e]
    if (e.kind === 'add') return []
    const w = walk(`${e.track}/${e.id}`)
    const moved = { ...e, track: w.key.slice(0, w.key.indexOf('/')), id: w.key.slice(w.key.indexOf('/') + 1) } as RoadmapEvent
    if (moved.kind === 'triage' && moved.at <= w.at) {
      const { backlog: _b, label: _l, ...rest } = moved
      return [rest as RoadmapEvent]
    }
    return [moved]
  })
  return { sorted, follow, taken: Object.fromEntries([...hops.keys()].map(k => [k, walk(k).key])) }
}

/**
 * The latest order of tracks an agent proposed, while the person has said nothing since: the tracks it
 * names that still stand open (two at least, or there is nothing to order).
 */
function proposedOrder(sorted: RoadmapEvent[], tracks: Map<string, RoadmapTrack>, sessions: Map<string, RoadmapSession>): RoadmapBoard['proposedOrder'] {
  let found: RoadmapBoard['proposedOrder']
  for (const e of sorted) {
    if (e.kind !== 'triage' || !Array.isArray(e.order)) continue
    if (e.origin === 'person') found = undefined
    else found = { tracks: e.order, by: sessions.get(e.session)?.title ?? 'an agent', at: e.at }
  }
  if (!found) return undefined
  const open = found.tracks.filter(n => {
    const t = tracks.get(n)
    return t && !t.archived
  })
  return open.length >= 2 ? { ...found, tracks: open } : undefined
}

/**
 * A track nobody placed takes the project of the chats that worked on it: the one most of its events came
 * from. A track whose chats never said (events written before projects existed) stays unplaced.
 */
function inferProjects(tracks: Map<string, RoadmapTrack>, sorted: RoadmapEvent[], projectAt: (session: string, at: number) => string | undefined) {
  // Each event counts for the project its session worked in when it was written, not where it works now.
  const of = (session: string, at: number) => projectAt(session, at)
  const votes = new Map<string, Map<string, number>>()
  for (const e of sorted) {
    if (e.kind !== 'plan' && e.kind !== 'step' && e.kind !== 'add' && e.kind !== 'review') continue
    const p = of(e.session, e.at)
    if (!p) continue
    const v = votes.get(e.track) ?? new Map<string, number>()
    v.set(p, (v.get(p) ?? 0) + 1)
    votes.set(e.track, v)
  }
  for (const t of tracks.values()) {
    if (t.projectBy) continue
    const v = [...(votes.get(t.name) ?? new Map<string, number>())].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    if (v[0]) {
      t.project = v[0][0]
      t.projectBy = 'inferred'
    }
  }
}

/** The last part of a project's key: `/x/repos/api` → `api`. */
/**
 * Projects in the order the pane shows them: the person's own order first, where they set one, and the
 * projects it leaves out after it; without one, this chat's project first. Then the most recently active.
 */
export function orderProjects<T extends { key: string; name: string; lastAt?: number }>(list: T[], order: string[] | undefined, here?: string): T[] {
  const at = (k: string) => {
    const i = order ? order.indexOf(k) : k === here ? 0 : -1
    return i < 0 ? Number.POSITIVE_INFINITY : i
  }
  return [...list].sort((a, b) => at(a.key) - at(b.key) || (b.lastAt ?? 0) - (a.lastAt ?? 0) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

export function projectLabel(key: string): string {
  return key.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || key
}

/** Every project named by a track or a session, each with a name unique among them. */
function projectsOf(tracks: RoadmapTrack[], sessions: RoadmapSession[]): RoadmapProject[] {
  const keys = [...new Set([...tracks.map(t => t.project), ...sessions.map(s => s.project)].filter((k): k is string => !!k))]
  const parts = new Map(keys.map(k => [k, k.split(/[\\/]/).filter(Boolean)]))
  // Its folder's name; where two share it, as many parent folders as it takes to tell them apart.
  const nameOf = (key: string) => {
    const own = parts.get(key) ?? []
    for (let n = 1; n <= own.length; n++) {
      const tail = own.slice(-n).join('/')
      if (!keys.some(o => o !== key && (parts.get(o) ?? []).slice(-n).join('/') === tail)) {
        return n === 1 ? projectLabel(key) : `${projectLabel(key)} (${own.slice(-n, -1).join('/')})`
      }
    }
    return key
  }
  // A folder can itself be called "a (x)", so a made-up name may still meet a real one: those fall back to
  // their full path, which no two projects share.
  const named = new Map(keys.map(k => [k, nameOf(k)]))
  const taken = (k: string) => keys.some(o => o !== k && named.get(o) === named.get(k))
  for (const k of keys.filter(taken)) named.set(k, k)
  return keys
    .map(key => ({
      key,
      name: named.get(key) ?? key,
      tracks: tracks.filter(t => t.project === key && !t.archived).length,
      archived: tracks.filter(t => t.project === key && t.archived).length,
      lastAt: Math.max(
        0,
        ...sessions.filter(s => s.project === key).map(s => s.lastAt),
        ...tracks.filter(t => t.project === key).flatMap(t => [t.createdAt, ...t.steps.map(s => s.lastAt ?? 0)]),
      ),
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/**
 * The board one project sees: its own tracks and those nobody placed, and the sessions (and their agents)
 * working in it or not saying where. `undefined` or `'*'` is every project. Tracks left out are named in `elsewhere`,
 * so a dependency on one can say it lives in another project.
 */
export function forProject(board: RoadmapBoard, project: string | undefined): RoadmapBoard {
  if (!project || project === '*') return board
  const name = (key: string) => (board.projects ?? []).find(p => p.key === key)?.name ?? projectLabel(key)
  // Like tracks: a chat in another project stays out; one that never said where it works shows everywhere.
  // A chat that started here and moved on stays for history (its start); `workingIn` says where it is now.
  const sessions = board.sessions.filter(s => !s.project || s.project === project || s.startProject === project)
  const ids = new Set(sessions.map(s => s.id))
  return {
    ...board,
    tracks: board.tracks.filter(t => !t.project || t.project === project),
    sessions,
    // An agent belongs to the project its session worked in when it started, wherever the session went since.
    agents: board.agents.filter(a => (a.project ? a.project === project : ids.has(a.session))),
    scope: project,
    elsewhere: Object.fromEntries(board.tracks.filter(t => t.project && t.project !== project).map(t => [t.name, name(t.project!)])),
  }
}

/** Whether a session works in the project a board shows now (a narrowed board keeps chats that moved on, for history). */
export function workingIn(board: RoadmapBoard, s: RoadmapSession): boolean {
  return !board.scope || !s.project || s.project === board.scope
}

/**
 * " (in project api)" when `ref` points into a track of another project than `from`'s — whether this board
 * shows that track (All) or left it out (one project) — else "".
 */
export function externalNote(board: RoadmapBoard, ref: string, from?: string): string {
  const name = ref.split('/')[0] ?? ''
  const hidden = board.elsewhere?.[name]
  if (hidden) return ` (in project ${hidden})`
  const owner = board.tracks.find(t => t.name === name)?.project
  const here = from === undefined ? undefined : board.tracks.find(t => t.name === from)?.project
  if (!owner || owner === here) return ''
  return ` (in project ${(board.projects ?? []).find(p => p.key === owner)?.name ?? projectLabel(owner)})`
}

export const ICONS: Record<RoadmapStatus, string> = {
  todo: '○',
  running: '◐',
  done: '✓',
  failed: '✗',
  blocked: '⊘',
  awaiting: '◆',
  skipped: '↷',
  moved: '↪',
}

/** What needs the person, across every track. */
export function attention(board: RoadmapBoard): {
  awaiting: RoadmapStep[]
  blocked: RoadmapStep[]
  failed: RoadmapStep[]
  stale: RoadmapStep[]
  brokenMoves: RoadmapStep[]
  unblocked: RoadmapStep[]
} {
  const all = board.tracks.filter(t => !setAside(t)).flatMap(t => t.steps)
  // What waits for the person's word waits whatever the track, a closed one included: this is the only
  // place to answer it, and it can still hold up work elsewhere (its dependents).
  const every = board.tracks.flatMap(t => t.steps)
  return {
    // A move whose chain ends nowhere (two moves confirmed at once into a loop, or a target gone): its
    // dependents stay blocked until the person undoes one.
    brokenMoves: every.filter(s => s.status === 'moved' && !s.movedFinal),
    awaiting: every.filter(s => s.status === 'awaiting'),
    blocked: all.filter(s => s.status === 'blocked' && !s.backlog),
    failed: all.filter(s => s.status === 'failed' && !s.backlog),
    stale: all.filter(s => s.stale && !s.backlog),
    // Free to start since the last day: the last step it waited on closed (a checkpoint in another track,
    // say), and nobody may have noticed.
    unblocked: all.filter(s => s.status === 'todo' && !s.backlog && s.unblockedAt !== undefined && board.at - s.unblockedAt < 86_400_000),
  }
}

export type ProposalGroup = { track: string; kind: 'moved' | 'skipped'; steps: RoadmapStep[] }

/**
 * Proposed moves and skips the person can answer together: two or more of one kind in one track. A move that
 * cannot be confirmed as it stands stays on its own, and so does work reported done: each has its own evidence.
 */
export function groupProposals(awaiting: RoadmapStep[]): { groups: ProposalGroup[]; single: RoadmapStep[] } {
  const groups = new Map<string, ProposalGroup>()
  const keyOf = (s: RoadmapStep) => `${s.track}::${s.proposed}`
  for (const s of awaiting) {
    if ((s.proposed !== 'moved' && s.proposed !== 'skipped') || s.moveProblem) continue
    const g = groups.get(keyOf(s)) ?? { track: s.track, kind: s.proposed, steps: [] }
    g.steps.push(s)
    groups.set(keyOf(s), g)
  }
  const kept = [...groups.values()].filter(g => g.steps.length > 1)
  const grouped = new Set(kept.flatMap(g => g.steps))
  return { groups: kept, single: awaiting.filter(s => !grouped.has(s)) }
}

export const YOUR_PHASE = 'Your items'

/**
 * Applies the person's own adds and the edits of any step over the plans. A plan replaces a
 * track's layout, so an added step the latest plan left out is put back (into its phase, or
 * "Your items"); a title is the latest word on it, plan or edit; a removal holds until a later
 * plan lays the step out again.
 */
function layOverPersonEdits(tracks: Map<string, RoadmapTrack>, sorted: RoadmapEvent[]) {
  // The brief an add or edit gives, field by field; `blockedBy` as a plan writes it (`<track>/<id>`).
  const brief = (step: RoadmapStep, e: Extract<RoadmapEvent, { kind: 'add' | 'edit' }>) => {
    if (e.why !== undefined) step.why = e.why || undefined
    if (e.scope !== undefined) step.scope = e.scope || undefined
    if (e.doneWhen !== undefined) step.doneWhen = e.doneWhen || undefined
    if (e.blockedBy !== undefined) step.blockedBy = e.blockedBy.map(r => (r.includes('/') ? r.replace(/^#/, '') : `${e.track}/${r}`))
  }
  const titledAt = new Map<string, number>()
  for (const t of tracks.values()) for (const s of t.steps) titledAt.set(`${t.name}/${s.id}`, t.updatedAt)
  for (const e of sorted) {
    if (e.kind !== 'add' && e.kind !== 'edit') continue
    const t = tracks.get(e.track)
    if (!t) continue
    const k = `${t.name}/${e.id}`
    const step = t.steps.find(s => s.id === e.id)
    if (e.kind === 'add') {
      if (step) {
        if (e.origin === 'person') step.addedBy = 'you'
        if (e.at > (titledAt.get(k) ?? 0)) {
          step.title = e.title
          if (e.checkpoint !== undefined) step.checkpoint = e.checkpoint
          brief(step, e)
          titledAt.set(k, e.at)
        }
        continue
      }
      const phaseName = e.phase || YOUR_PHASE
      let phase = t.phases.find(p => p.name === phaseName)
      if (!phase) {
        phase = { name: phaseName, stepIds: [] }
        t.phases.push(phase)
      }
      phase.stepIds.push(e.id)
      t.steps.push({
        track: t.name,
        id: e.id,
        title: e.title,
        phase: phaseName,
        status: 'todo',
        checkpoint: e.checkpoint === true,
        blockedBy: [],
        agents: [],
        backlog: false,
        reviews: [],
        review: e.review,
        addedBy: e.origin === 'person' ? 'you' : undefined,
      })
      brief(t.steps[t.steps.length - 1]!, e)
      titledAt.set(k, e.at)
      continue
    }
    if (!step || e.at <= (titledAt.get(k) ?? 0)) continue
    brief(step, e)
    if (e.removed) {
      t.steps = t.steps.filter(s => s.id !== e.id)
      for (const p of t.phases) p.stepIds = p.stepIds.filter(id => id !== e.id)
      t.phases = t.phases.filter(p => p.stepIds.length > 0 || p.name !== YOUR_PHASE)
    } else if (e.title) {
      step.title = e.title
    }
    titledAt.set(k, e.at)
  }
}

/**
 * Priority and backlog, per field: the person's latest word wins; an agent's latest applies only
 * where the person has said nothing, so no agent reprioritizes what the person decided.
 */
function applyTriage(
  tracks: Map<string, RoadmapTrack>,
  sorted: RoadmapEvent[],
  sessions: Map<string, RoadmapSession>,
) {
  type Said = { at: number; person: boolean; by: string }
  const prio = new Map<string, Said & { value: RoadmapPriority | null }>()
  const back = new Map<string, Said & { value: boolean }>()
  const label = new Map<string, Said & { value: string | null }>()
  const hold = new Map<string, Said & { value: string | null }>()
  const archived = new Map<string, boolean>()
  const declared = new Map<string, boolean>()
  const ranked = new Map<string, number>()
  const placed = new Map<string, string | null>()
  const wins = (old: Said | undefined, next: Said) => !old || (next.person ? true : !old.person)
  for (const e of sorted) {
    if (e.kind !== 'triage') continue
    const k = e.id === undefined ? e.track : `${e.track}/${e.id}`
    const person = e.origin === 'person'
    const by = person ? 'you' : (sessions.get(e.session)?.title ?? 'an agent')
    if (e.priority !== undefined && wins(prio.get(k), { at: e.at, person, by })) {
      prio.set(k, { at: e.at, person, by, value: e.priority })
    }
    if (e.backlog !== undefined && wins(back.get(k), { at: e.at, person, by })) {
      back.set(k, { at: e.at, person, by, value: e.backlog })
    }
    if (e.label !== undefined && e.id !== undefined && wins(label.get(k), { at: e.at, person, by })) {
      label.set(k, { at: e.at, person, by, value: typeof e.label === 'string' && e.label.trim() ? e.label.trim() : null })
    }
    if (e.hold !== undefined && e.id === undefined && wins(hold.get(k), { at: e.at, person, by })) {
      hold.set(k, { at: e.at, person, by, value: typeof e.hold === 'string' && e.hold.trim() ? e.hold.trim() : null })
    }
    // Archiving is the person's decision alone: a worker's word on it is ignored.
    if (e.archived !== undefined && person && e.id === undefined) archived.set(e.track, e.archived)
    // And so is declaring a whole track done.
    if (e.done !== undefined && person && e.id === undefined) declared.set(e.track, e.done)
    // And where a track stands in the list.
    if (typeof e.rank === 'number' && Number.isFinite(e.rank) && person && e.id === undefined) ranked.set(e.track, e.rank)
    // An order the person accepted: those tracks take, in that order, the places they hold among the rest.
    if (Array.isArray(e.order) && person) {
      const named = e.order.filter(n => tracks.has(n))
      const slots = named.map(n => ranked.get(n) ?? tracks.get(n)!.createdAt).sort((a, b) => a - b)
      named.forEach((n, i) => ranked.set(n, slots[i]!))
    }
    // So is placing a track in a project.
    if (e.project !== undefined && person && e.id === undefined) placed.set(e.track, e.project)
  }
  for (const t of tracks.values()) {
    const tp = prio.get(t.name)
    const tb = back.get(t.name)
    t.priority = tp?.value ?? undefined
    const th = hold.get(t.name)
    t.backlog = tb?.value === true
    t.hold = th?.value ?? undefined
    t.archived = archived.get(t.name) === true
    t.doneByPerson = declared.get(t.name) === true || undefined
    t.rank = ranked.get(t.name) ?? t.createdAt
    if (placed.has(t.name)) {
      t.project = placed.get(t.name) ?? undefined
      t.projectBy = 'you'
    }
    t.triagedBy = [tp, tb, th].filter((x): x is NonNullable<typeof x> => !!x).sort((x, y) => y.at - x.at)[0]?.by
    for (const s of t.steps) {
      const k = `${t.name}/${s.id}`
      const p = prio.get(k)
      const b = back.get(k)
      s.priority = p?.value ?? undefined
      s.backlog = b?.value === true
      s.label = label.get(k)?.value ?? undefined
      const last = [p, b].filter((x): x is NonNullable<typeof x> => !!x).sort((x, y) => y.at - x.at)[0]
      s.triagedBy = last?.by
    }
  }
}

/** A track out of the open list: archived, on hold, or set aside in the backlog. */
export function setAside(t: Pick<RoadmapTrack, 'backlog' | 'archived' | 'hold'>): boolean {
  return t.backlog || t.archived || !!t.hold
}

/** The model family an actor belongs to: `claude`, `codex`, … (`claude-opus` and `claude` are one). */
export function family(actor: string | undefined): string {
  // The leading letters only: claude, Claude, claude-opus, claude_code, claude.opus are all "claude".
  return (actor ?? '').toLowerCase().match(/^[a-z]+/)?.[0] ?? 'unknown'
}

const INDEPENDENCE = ['any', 'other-session', 'cross-model'] as const

/**
 * A review policy as written in the journal, read one way everywhere and failing closed: a policy that
 * does not say `required: false` requires a review; a missing or unknown independence is cross-model
 * (the strictest, as the plan tool's default); a missing or unknown mode is standard.
 */
export function policyOf(raw: unknown): RoadmapReviewPolicy | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as { required?: unknown; independence?: unknown; mode?: unknown }
  if (r.required === false || r.required === 'false') return { required: false }
  const independence = (INDEPENDENCE as readonly unknown[]).includes(r.independence)
    ? (r.independence as RoadmapReviewPolicy['independence'])
    : 'cross-model'
  return { required: true, independence, mode: r.mode === 'adversarial' ? 'adversarial' : 'standard' }
}

/**
 * The stricter of two policies, part by part: required if either requires, the stronger
 * independence and the stronger mode of the two. A later plan can raise a policy, never lower any part.
 */
export function stricter(next: RoadmapReviewPolicy | undefined, prev: RoadmapReviewPolicy | undefined): RoadmapReviewPolicy | undefined {
  if (!prev?.required) return next ?? prev
  if (!next?.required) return prev
  const rank = (p: RoadmapReviewPolicy) => INDEPENDENCE.indexOf(p.independence ?? 'cross-model')
  return {
    required: true,
    independence: INDEPENDENCE[Math.max(rank(next), rank(prev))],
    mode: next.mode === 'adversarial' || prev.mode === 'adversarial' ? 'adversarial' : 'standard',
  }
}

function same(a: RoadmapReviewPolicy | undefined, b: RoadmapReviewPolicy | undefined): boolean {
  if (!a?.required || !b?.required) return !a?.required && !b?.required
  return (a.independence ?? 'cross-model') === (b.independence ?? 'cross-model') && (a.mode ?? 'standard') === (b.mode ?? 'standard')
}

/** Whether a review counts under a policy, given who implemented the step. */
export function qualifies(
  policy: RoadmapReviewPolicy,
  implementer: { actor: string; session: string } | undefined,
  review: RoadmapReview,
): boolean {
  if (!implementer) return true
  // Cross-model needs a reviewer whose identity a host established: a bare --actor proves nothing.
  if (policy.independence === 'cross-model') return review.via !== 'declared' && family(review.actor) !== family(implementer.actor)
  if (policy.independence === 'other-session') return review.session !== implementer.session
  return true
}

/** One line naming a policy: "cross-model review (adversarial)". */
export function policyText(policy: RoadmapReviewPolicy | undefined): string {
  if (!policy?.required) return 'no review required'
  const who = policy.independence === 'cross-model' ? 'cross-model' : policy.independence === 'other-session' ? 'independent' : 'any'
  return `${who} review${policy.mode === 'adversarial' ? ' (adversarial)' : ''} required`
}

/** A policy in a few words: "cross-model, adversarial", "fresh chat", "any", "none". */
export function policyShort(policy: RoadmapReviewPolicy | undefined): string {
  if (!policy?.required) return 'none'
  const who = policy.independence === 'cross-model' ? 'cross-model' : policy.independence === 'other-session' ? 'fresh chat' : 'any'
  return `${who}${policy.mode === 'adversarial' ? ', adversarial' : ''}`
}

/** What may block a step in review, said to every reviewer: in a step's brief, on starting a review, on a refusal. */
export const BLOCKING_RULE =
  'What blocks: fail only for a finding that (done-when) leaves the step\'s done criteria unmet, (regression) breaks ' +
  'what worked before, (real-use) goes wrong in normal use, or (serious) loses data, money or security, even if rare. ' +
  'Each finding names a concrete scenario that leads to it, its likelihood (high, medium, low) and its impact; "could in theory" ' +
  'with no path to it does not block. Everything else is verdict findings: the step passes and those go to the backlog. ' +
  'After the first round, check the fixes and what they broke; a new finding in work already reviewed blocks only if serious.'

/** Whether a finding holds the step back. */
export function blocking(f: RoadmapFinding): boolean {
  return f.blocks !== undefined && f.blocks !== 'no'
}

/** "blocks (real-use), likelihood high: Lost photo on retry — two retries in a row → the photo is gone". */
export function findingText(f: RoadmapFinding): string {
  const how = f.blocks === undefined ? '' : blocking(f) ? `blocks${f.blocks === 'yes' ? '' : ` (${f.blocks})`}` : 'does not block'
  const head = [how, f.likelihood ? `likelihood ${f.likelihood}` : ''].filter(Boolean).join(', ')
  return `${head ? `${head}: ` : ''}${f.title}${f.scenario ? ` — ${f.scenario}` : ''}${f.impact ? ` → ${f.impact}` : ''}`
}

/** A failed review whose findings, by its own word, hold nothing back (carried over from Codex, say). */
export function nothingBlocks(r: Pick<RoadmapReview, 'verdict' | 'findings'>): boolean {
  return r.verdict === 'fail' && !!r.findings?.length && r.findings.every(f => f.blocks === 'no')
}

/** What a reviewer says it did — "adversarial · fresh · tests run" — declared, never verified. */
export function declaredText(r: RoadmapReview): string {
  return [
    r.mode ?? '',
    r.fresh === true ? 'fresh' : r.fresh === false ? 'not fresh' : '',
    r.ranTests === true ? 'tests run' : r.ranTests === false ? 'no tests run' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Where a review, by its own declaration, falls short of the mode its policy asks for. Shown, never enforced. */
export function declaredShort(policy: RoadmapReviewPolicy | undefined, r: RoadmapReview): string | undefined {
  if (!policy?.required || policy.mode !== 'adversarial' || r.verdict === 'fail' || r.mode === 'adversarial') return undefined
  return r.mode ? 'declared standard, adversarial asked' : 'no mode declared, adversarial asked'
}

/** "↓ cross-model → fresh chat (no Codex limit), 2026-11-11": a policy the person lowered. */
export function loweredText(s: Pick<RoadmapStep, 'lowered'>): string | undefined {
  const l = s.lowered
  if (!l) return undefined
  return `↓ ${policyShort(l.from)} → ${policyShort(l.to)}${l.reason ? ` (${l.reason})` : ''}, ${new Date(l.at).toISOString().slice(0, 10)}`
}

export const PRIORITIES: RoadmapPriority[] = ['P0', 'P1', 'P2', 'P3']

/**
 * The rank that moves `name` one place up or down, or to the top, among `list` (the tracks shown
 * together, in order); undefined when it cannot move that way.
 */
export function rankFor(list: RoadmapTrack[], name: string, move: 'up' | 'down' | 'top'): number | undefined {
  const i = list.findIndex(t => t.name === name)
  if (i < 0) return undefined
  const at = (j: number) => list[j]!.rank
  const STEP = 60_000
  if (move === 'top') return i === 0 ? undefined : at(0) - STEP
  if (move === 'up') return i === 0 ? undefined : i === 1 ? at(0) - STEP : (at(i - 2) + at(i - 1)) / 2
  return i === list.length - 1 ? undefined : i === list.length - 2 ? at(i + 1) + STEP : (at(i + 1) + at(i + 2)) / 2
}

/** P0 first, unprioritized last; ties keep the plan's order. */
const OPEN: RoadmapStatus[] = ['todo', 'running', 'blocked', 'awaiting', 'failed']

/**
 * What waits on what, read from blocked_by across tracks: each open step's count of open steps it unblocks
 * (directly and down the chain); for each track, the step to pick up next and its longest open chain. A
 * dependent of a moved step waits on where the obligation went, so the chain runs through moves. Order of
 * steps only — no dates, no durations.
 */
function chainsOf(tracks: Map<string, RoadmapTrack>, sessions: Map<string, RoadmapSession>, agents: Map<string, RoadmapAgent>) {
  const steps = new Map<string, RoadmapStep>()
  const owner = new Map<string, RoadmapTrack>()
  for (const t of tracks.values()) for (const s of t.steps) {
    steps.set(`${t.name}/${s.id}`, s)
    owner.set(`${t.name}/${s.id}`, t)
  }
  // A reference to a moved step stands for the end of its chain of moves.
  const resolve = (ref: string) => {
    const s = steps.get(ref)
    return s?.status === 'moved' ? s.movedFinal : ref
  }
  // Open, and not set aside — on its own or with its whole track (backlog or archived): the Chains tab
  // leaves those out too, so the counts and the graph tell the same story.
  const open = (ref: string) => {
    const s = steps.get(ref)
    const t = owner.get(ref)
    return !!s && OPEN.includes(s.status) && !s.backlog && !!t && !setAside(t)
  }
  const dependents = new Map<string, Set<string>>()
  for (const [ref, s] of steps) {
    if (!open(ref)) continue
    for (const dep of s.blockedBy) {
      const to = resolve(dep)
      if (!to || to === ref) continue
      dependents.set(to, (dependents.get(to) ?? new Set()).add(ref))
    }
  }
  // Open steps reachable through open dependents; the walk never loops, whatever the journal holds.
  const below = (ref: string) => {
    const seen = new Set<string>()
    const stack = [...(dependents.get(ref) ?? [])]
    while (stack.length) {
      const r = stack.pop()!
      if (seen.has(r) || r === ref || !open(r)) continue
      seen.add(r)
      stack.push(...(dependents.get(r) ?? []))
    }
    return seen.size
  }
  const depth = new Map<string, number>()
  const deepest = (ref: string, path: Set<string>): number => {
    if (depth.has(ref)) return depth.get(ref)!
    if (path.has(ref)) return 0
    path.add(ref)
    let most = 0
    for (const r of dependents.get(ref) ?? []) if (open(r)) most = Math.max(most, deepest(r, path))
    path.delete(ref)
    depth.set(ref, 1 + most)
    return 1 + most
  }
  const held = new Set([...sessions.values()].filter(s => s.isLive && s.focus).map(s => s.focus!))
  const worked = new Set([...agents.values()].filter(a => a.status === 'running' && a.track && a.step).map(a => `${a.track}/${a.step}`))
  for (const t of tracks.values()) {
    let longest = 0
    const free: RoadmapStep[] = []
    for (const s of t.steps) {
      const ref = `${t.name}/${s.id}`
      s.unblocks = undefined
      if (!open(ref)) continue
      s.unblocks = below(ref)
      longest = Math.max(longest, deepest(ref, new Set()))
      if (s.status === 'todo' && !held.has(ref) && !worked.has(ref)) free.push(s)
    }
    t.longest = longest || undefined
    const pick = free.sort((a, b) => byPriority(a, b) || (b.unblocks ?? 0) - (a.unblocks ?? 0))[0]
    t.next = pick ? `${t.name}/${pick.id}` : undefined
  }
}

export type ChainNode = {
  ref: string
  track: string
  id: string
  title: string
  status: RoadmapStatus
  checkpoint: boolean
  /** The step its track offers to pick up next. */
  next: boolean
  /** On the longest chain of open steps. */
  critical: boolean
  /** Column, left to right: the longest path of prerequisites before it. */
  layer: number
  /** Row within its column. */
  row: number
  /** The project it lies in, when the graph shows another one's chains (a dependency across projects). */
  external?: string
  /** With one track in focus: a step of another track it waits on, or that waits on it. */
  foreign?: boolean
}
export type ChainEdge = { from: string; to: string; moved: boolean; critical: boolean }
export type ChainGraph = {
  nodes: ChainNode[]
  edges: ChainEdge[]
  layers: number
  rows: number
  /** With one track in focus: its finished steps left out (they lead to nothing still open). */
  hidden?: number
}

/**
 * The dependency graph of a board as boxes and arrows: every step that waits on another or is waited on
 * (or was moved), an arrow from a prerequisite to what waits on it, a dashed one from a moved step to
 * where its obligation went. Columns follow the longest path of prerequisites, so a chain reads left to
 * right; the longest chain of open steps is marked. Sets aside backlog and archived tracks. No time axis.
 */
export function chainGraph(board: RoadmapBoard, project?: string, opts: { track?: string; done?: boolean; focus?: string } = {}): ChainGraph {
  // `board` is the whole board, so a chain crossing into another project keeps its arrows; `project` keeps
  // the chains that touch that project's (or unplaced) steps and marks the steps of other projects.
  const scope = project && project !== '*' ? project : undefined
  const every = new Map<string, RoadmapStep>()
  for (const t of board.tracks) for (const s of t.steps) every.set(`${t.name}/${s.id}`, s)
  // By name, not by recent activity: the same plan always draws (and exports) the same way.
  const tracks = board.tracks.filter(t => !setAside(t)).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const order = new Map(tracks.map((t, i) => [t.name, i]))
  const steps = new Map<string, { t: RoadmapTrack; s: RoadmapStep; at: number }>()
  for (const t of tracks) t.steps.forEach((s, i) => { if (!s.backlog && !movedAway(s)) steps.set(`${t.name}/${s.id}`, { t, s, at: i }) })
  const edges: ChainEdge[] = []
  // A step waiting on a moved step waits on where its obligation went: the arrow comes from there.
  // (Read over every track: the moved step may lie in a track set aside, its target in a live one.)
  const now = (dep: string) => {
    const m = every.get(dep)
    return m?.status === 'moved' && m.movedFinal && steps.has(m.movedFinal) ? m.movedFinal : dep
  }
  for (const [ref, { s }] of steps) {
    for (const dep of new Set(s.blockedBy.map(now))) if (steps.has(dep) && dep !== ref) edges.push({ from: dep, to: ref, moved: false, critical: false })
    if (s.status === 'moved' && s.movedTo && steps.has(s.movedTo) && s.movedTo !== ref) edges.push({ from: ref, to: s.movedTo, moved: true, critical: false })
  }
  if (scope) {
    // Keep each chain that reaches a step of this project (or one placed nowhere), whole.
    const near = new Map<string, string[]>()
    for (const e of edges) {
      near.set(e.from, [...(near.get(e.from) ?? []), e.to])
      near.set(e.to, [...(near.get(e.to) ?? []), e.from])
    }
    const mine = (ref: string) => {
      const p = steps.get(ref)?.t.project
      return !p || p === scope
    }
    const keep = new Set<string>()
    const stack = [...near.keys()].filter(mine)
    while (stack.length) {
      const r = stack.pop()!
      if (keep.has(r)) continue
      keep.add(r)
      stack.push(...(near.get(r) ?? []))
    }
    edges.splice(0, edges.length, ...edges.filter(e => keep.has(e.from) && keep.has(e.to)))
  }
  // One track in focus: its steps in some chain, and the steps of other tracks right next to them. Its
  // finished steps are folded away unless they stand right before (or after) open work, or are this
  // chat's — so the picture shows the road ahead with its immediate context.
  let hidden = 0
  if (opts.track) {
    const mine = (ref: string) => steps.get(ref)?.t.name === opts.track
    const live = (ref: string) => {
      const x = steps.get(ref)?.s
      return !!x && OPEN.includes(x.status)
    }
    const touches = (ref: string) => edges.some(e => (e.from === ref && live(e.to)) || (e.to === ref && live(e.from)))
    const own = new Set(edges.flatMap(e => [e.from, e.to]).filter(mine))
    const kept = new Set([...own].filter(ref => opts.done || live(ref) || touches(ref) || ref === opts.focus))
    hidden = own.size - kept.size
    const near = edges.filter(e => (kept.has(e.from) && !mine(e.to)) || (kept.has(e.to) && !mine(e.from))).flatMap(e => [e.from, e.to])
    for (const ref of near) kept.add(ref)
    // Every arrow between two steps on the picture stays — between two neighbours from other tracks too,
    // or a chain through them (a/1 → b/1 → c/1 → a/2) would break in two.
    edges.splice(0, edges.length, ...edges.filter(e => kept.has(e.from) && kept.has(e.to)))
  }
  // An arrow that a longer path already implies (A → B → C makes A → C redundant) is dropped: the picture
  // shows each dependency once, and the order of steps and the longest chain stay the same.
  const plain = edges.filter(e => !e.moved)
  const reaches = (from: string, to: string, skip: ChainEdge) => {
    const seen = new Set<string>()
    const stack = [from]
    while (stack.length) {
      const r = stack.pop()!
      for (const e of plain) {
        if (e === skip || e.from !== r || seen.has(e.to)) continue
        if (e.to === to) return true
        seen.add(e.to)
        stack.push(e.to)
      }
    }
    return false
  }
  const redundant = new Set(plain.filter(e => reaches(e.from, e.to, e)))
  edges.splice(0, edges.length, ...edges.filter(e => !redundant.has(e)))
  const projectName = (key: string) => (board.projects ?? []).find(p => p.key === key)?.name ?? projectLabel(key)
  const used = new Set(edges.flatMap(e => [e.from, e.to]))
  const into = new Map<string, string[]>()
  const out = new Map<string, string[]>()
  for (const e of edges) {
    into.set(e.to, [...(into.get(e.to) ?? []), e.from])
    out.set(e.from, [...(out.get(e.from) ?? []), e.to])
  }
  // Column: the longest path of prerequisites; a loop written by hand stops the walk instead of hanging it.
  const layer = new Map<string, number>()
  const place = (ref: string, path: Set<string>): number => {
    if (layer.has(ref)) return layer.get(ref)!
    if (path.has(ref)) return 0
    path.add(ref)
    const l = Math.max(-1, ...(into.get(ref) ?? []).map(r => place(r, path))) + 1
    path.delete(ref)
    layer.set(ref, l)
    return l
  }
  for (const ref of used) place(ref, new Set())
  // The longest chain of open steps: from the open step with the deepest run of open steps after it.
  const open = (ref: string) => {
    const x = steps.get(ref)?.s
    return !!x && OPEN.includes(x.status)
  }
  const depth = new Map<string, number>()
  const deep = (ref: string, path: Set<string>): number => {
    if (depth.has(ref)) return depth.get(ref)!
    if (path.has(ref) || !open(ref)) return 0
    path.add(ref)
    const d = 1 + Math.max(0, ...(out.get(ref) ?? []).map(r => deep(r, path)))
    path.delete(ref)
    depth.set(ref, d)
    return d
  }
  const byPlace = (a: string, b: string) => {
    const x = steps.get(a)!
    const y = steps.get(b)!
    return (order.get(x.t.name) ?? 0) - (order.get(y.t.name) ?? 0) || x.at - y.at
  }
  const refs = [...used].sort(byPlace)
  const critical = new Set<string>()
  let head = refs.filter(open).sort((a, b) => deep(b, new Set()) - deep(a, new Set()) || byPlace(a, b))[0]
  if (head && deep(head, new Set()) > 1) {
    while (head && !critical.has(head)) {
      critical.add(head)
      const nextOpen: string[] = (out.get(head) ?? []).filter(open).sort((a, b) => deep(b, new Set()) - deep(a, new Set()) || byPlace(a, b))
      head = nextOpen[0]
    }
  }
  for (const e of edges) e.critical = critical.has(e.from) && critical.has(e.to) && !e.moved
  const rowsIn = new Map<number, number>()
  const nodes: ChainNode[] = refs.map(ref => {
    const { t, s } = steps.get(ref)!
    const l = layer.get(ref) ?? 0
    const row = rowsIn.get(l) ?? 0
    rowsIn.set(l, row + 1)
    const external = scope && t.project && t.project !== scope ? projectName(t.project) : undefined
    const foreign = opts.track !== undefined && t.name !== opts.track
    return { ref, track: t.name, id: s.id, title: s.title, status: s.status, checkpoint: s.checkpoint, next: t.next === ref, critical: critical.has(ref), layer: l, row, external, foreign }
  })
  edges.sort((a, b) => byPlace(a.from, b.from) || byPlace(a.to, b.to))
  return { nodes, edges, layers: Math.max(0, ...nodes.map(n => n.layer + 1)), rows: Math.max(0, ...rowsIn.values()), hidden }
}

/** A node id Mermaid accepts, stable for the same step: letters, digits and underscores only. */
function mermaidId(ref: string): string {
  // Each character whole (a string iterates by code point): 😀 and 😁 differ, as they must. Anything but a
  // letter or a digit — "_" included — is written as its code, so no two refs meet.
  return 's_' + [...ref].map(c => (/[A-Za-z0-9]/.test(c) ? c : `_${c.codePointAt(0)!.toString(16)}_`)).join('')
}

/**
 * The graph as a Mermaid flowchart, for a commit, a .md document, a PR or an issue (GitHub, GitLab and
 * Gitea render it). The same board always gives the same text, so a diff shows only what changed.
 */
export function mermaidOf(g: ChainGraph, opts: { fence?: boolean } = {}): string {
  const label = (n: ChainNode) =>
    `${ICONS[n.status]} ${n.ref} ${n.title}${n.external ? ` (in project ${n.external})` : ''}`.replace(/"/g, '#quot;').replace(/[\r\n]+/g, ' ')
  const lines = ['flowchart LR']
  if (g.nodes.length === 0) lines.push('  empty["no dependencies between steps yet"]')
  for (const n of g.nodes) {
    const id = mermaidId(n.ref)
    // A checkpoint is the person's to close: a hexagon.
    lines.push(`  ${id}${n.checkpoint ? `{{"${label(n)}"}}` : `["${label(n)}"]`}:::${n.status}`)
  }
  for (const e of g.edges) lines.push(`  ${mermaidId(e.from)} ${e.moved ? '-.->|moved|' : e.critical ? '==>' : '-->'} ${mermaidId(e.to)}`)
  const nexts = g.nodes.filter(n => n.next).map(n => mermaidId(n.ref))
  if (nexts.length) lines.push(`  class ${nexts.join(',')} next`)
  lines.push(
    '  classDef done fill:#d8f3dc,stroke:#3fb950,color:#1f2328',
    '  classDef running fill:#fff1c2,stroke:#d29922,color:#1f2328',
    '  classDef awaiting fill:#dbeafe,stroke:#58a6ff,color:#1f2328',
    '  classDef blocked fill:#eceff1,stroke:#8b949e,color:#1f2328,stroke-dasharray:4 3',
    '  classDef failed fill:#fde2e1,stroke:#e5534b,color:#1f2328',
    '  classDef todo fill:#ffffff,stroke:#8b949e,color:#1f2328',
    '  classDef skipped fill:#f6f8fa,stroke:#d0d7de,color:#57606a',
    '  classDef moved fill:#f6f8fa,stroke:#d0d7de,color:#57606a,stroke-dasharray:2 2',
    '  classDef next stroke-width:3px',
  )
  const body = lines.join('\n')
  return opts.fence === false ? body : '```mermaid\n' + body + '\n```'
}

/** The graph as plain text, for a terminal: each chain from where it starts, one arrow per step. */
export function chainText(g: ChainGraph, focus?: string): string[] {
  if (g.nodes.length === 0) return []
  const node = new Map(g.nodes.map(n => [n.ref, n]))
  const kids = new Map<string, ChainEdge[]>()
  for (const e of g.edges) kids.set(e.from, [...(kids.get(e.from) ?? []), e])
  const hasParent = new Set(g.edges.map(e => e.to))
  const lines: string[] = []
  const seen = new Set<string>()
  const walk = (ref: string, indent: string, via?: ChainEdge) => {
    const n = node.get(ref)!
    const arrow = via ? (via.moved ? '↪ ' : '→ ') : ''
    const marks = `${n.ref === focus ? '  ● this chat' : ''}${n.next ? '  ▸ next' : ''}${n.critical ? '  ★' : ''}`
    if (seen.has(ref)) {
      lines.push(`${indent}${arrow}${ICONS[n.status]} ${ref} (above)`)
      return
    }
    seen.add(ref)
    lines.push(`${indent}${arrow}${ICONS[n.status]} ${ref} ${n.title}${n.external ? ` (in project ${n.external})` : ''}${marks}`)
    // A straight run stays at one indent; only a fork indents its branches — so a long chain reads
    // down the page instead of drifting off to the right.
    const next = kids.get(ref) ?? []
    for (const e of next) walk(e.to, next.length > 1 ? indent + '   ' : indent, e)
  }
  for (const n of g.nodes) if (!hasParent.has(n.ref)) walk(n.ref, '')
  // A loop has no start: begin it at its first step.
  for (const n of g.nodes) if (!seen.has(n.ref)) walk(n.ref, '')
  return lines
}

export function byPriority(a: RoadmapStep, b: RoadmapStep): number {
  const rank = (s: RoadmapStep) => (s.priority ? PRIORITIES.indexOf(s.priority) : PRIORITIES.length)
  return rank(a) - rank(b)
}

/**
 * A fresh id with a prefix (u for the person's items, f for follow-ups) and a short random part:
 * two chats adding at the same moment never pick the same id, which a counter would.
 */
export function nextId(track: RoadmapTrack, events: RoadmapEvent[], prefix: string): string {
  const used = new Set([...track.steps.map(s => s.id), ...events.filter(e => e.kind === 'add' && e.track === track.name).map(e => (e as { id: string }).id)])
  for (;;) {
    const id = `${prefix}${Math.random().toString(36).slice(2, 7).padEnd(5, '0')}`
    if (!used.has(id)) return id
  }
}

export function nextPersonId(track: RoadmapTrack, events: RoadmapEvent[]): string {
  return nextId(track, events, 'u')
}

export const FOLLOW_UPS = 'Follow-ups'

/** A loop in the `blocked_by` graph across all tracks, as `a → b → … → a`, or undefined. */
export function findCycle(tracks: RoadmapTrack[]): string[] | undefined {
  const edges = new Map<string, string[]>()
  for (const t of tracks) for (const s of t.steps) edges.set(`${t.name}/${s.id}`, s.blockedBy)
  const state = new Map<string, 1 | 2>()
  const path: string[] = []
  const visit = (node: string): string[] | undefined => {
    if (state.get(node) === 2) return undefined
    if (state.get(node) === 1) return [...path.slice(path.indexOf(node)), node]
    state.set(node, 1)
    path.push(node)
    for (const next of edges.get(node) ?? []) {
      if (!edges.has(next)) continue
      const loop = visit(next)
      if (loop) return loop
    }
    path.pop()
    state.set(node, 2)
    return undefined
  }
  for (const node of edges.keys()) {
    const loop = visit(node)
    if (loop) return loop
  }
  return undefined
}

/** Everything an agent needs before working on one step: what, why, the boundaries, when it is done. */
export function brief(board: RoadmapBoard, track: string, id: string, me?: string): string | undefined {
  const t = board.tracks.find(x => x.name === track)
  const s = t?.steps.find(x => x.id === id)
  if (!t || !s) return undefined
  const ref = (r: string) => {
    const [tn, sid] = [r.slice(0, r.indexOf('/')), r.slice(r.indexOf('/') + 1)]
    const owner = board.tracks.find(x => x.name === tn)
    const dep = owner?.steps.find(x => x.id === sid)
    const other = owner?.project && owner.project !== t.project ? ` [in project ${(board.projects ?? []).find(p => p.key === owner.project)?.name ?? projectLabel(owner.project)}]` : ''
    return dep
      ? `${ICONS[dep.status]} ${r}${other} ${dep.title} (${dep.status}${dep.status === 'skipped' ? `: ${dep.skipReason ?? 'no reason'}` : ''}${dep.status === 'moved' ? ` to ${dep.movedFinal ?? `${dep.movedTo ?? '?'}, chain broken`} — this waits on that step now` : ''})`
      : `? ${r} (unknown)`
  }
  const dependents = board.tracks.flatMap(x =>
    x.steps.filter(y => y.blockedBy.includes(`${track}/${id}`)).map(y => `${ICONS[y.status]} ${x.name}/${y.id} ${y.title}`),
  )
  const lines = [
    `${track}/${id} — ${s.title}`,
    `Track: ${t.title}${t.hold ? ` (TRACK ON HOLD until: ${t.hold} — do not work on it unless asked)` : t.backlog ? ' (track in backlog)' : ''} · phase: ${s.phase}${t.project ? ` · project: ${(board.projects ?? []).find(p => p.key === t.project)?.name ?? projectLabel(t.project)}` : ''}`,
    `Status: ${s.status}${s.status === 'skipped' ? ` (${s.skipReason ?? 'no reason'})` : ''}${s.status === 'awaiting' && s.proposed === 'skipped' ? ` (a skip is proposed: ${s.skipReason ?? 'no reason'})` : ''}${s.status === 'awaiting' && s.proposed === 'moved' ? ` (a move to ${s.movedTo ?? '?'} is proposed: ${s.moveReason ?? 'no reason'})` : ''}${s.priority ? ` · priority ${s.priority}` : ''}${s.backlog ? ` · IN THE PROJECT'S BACKLOG (${s.label ?? track}) — do not work on it unless asked; when asked, take it into a track` : ''}${s.checkpoint ? ' · checkpoint: the person closes it' : ''}${s.addedBy ? ' · added by the person' : ''}`,
    Object.entries(board.taken ?? {}).some(([, to]) => to === `${track}/${id}`)
      ? `Taken here from: ${Object.entries(board.taken ?? {}).filter(([, to]) => to === `${track}/${id}`).map(([from]) => from).join(', ')} (those refs still lead here)`
      : '',
    s.stale
      ? 'Stale: marked running, but no chat or agent has been on it for hours — probably abandoned. Take it over (mark it running) or ask the person.'
      : '',
    s.status === 'moved'
      ? s.movedFinal
        ? `Moved: its obligation now lives in ${s.movedFinal}${s.movedTo !== s.movedFinal ? ` (through ${s.movedTo})` : ''}${s.moveReason ? ` — ${s.moveReason}` : ''}. Do the work there, not here.`
        : `Moved to ${s.movedTo ?? '?'}, but that chain of moves is broken or loops: the obligation ends nowhere, so its dependents stay blocked. Ask the person.`
      : '',
    s.carries?.length ? `Also answers for: ${s.carries.join(', ')} (their obligations were moved here; done here counts for them).` : '',
    s.why ? `Why: ${s.why}` : 'Why: (not written — ask, or infer it from the track and say so)',
    s.scope ? `Scope: ${s.scope}` : '',
    s.doneWhen ? `Done when: ${s.doneWhen}` : 'Done when: (not written — agree it before you call it done)',
    s.review?.required && s.status === 'awaiting' && s.reportedAt !== undefined
      ? `Reviewing it? Do not mark it running — that reopens the work for its implementer. Record your verdict with roadmap review (roadmap review ${track}/${id} --start shows you are on it).`
      : '',
    s.review?.required
      ? `Review: ${policyText(s.review)}${s.implementer ? ` · implemented by ${family(s.implementer.actor)}` : ''}${
          s.review.independence === 'cross-model' && board.secondModel?.off
            ? ' → no second model is at hand (the person\'s setting): a review by a fresh chat, not the one that did the work, counts'
            : s.review.independence === 'cross-model' && s.implementer
              ? ` → the reviewer must not be ${family(s.implementer.actor)}`
              : ''
        }. ${
          s.reviewState === 'satisfied'
            ? 'A qualifying review passed.'
            : s.reviewState === 'reviewed'
              ? `A cross-model review passed (${s.passedReview?.actor ?? 'another model'}${s.passedReview?.via ? `, via ${s.passedReview.via}` : ''}); the person confirms it in the Roadmap pane — no agent can prove which model wrote a review.`
              : s.reviewState === 'failed'
              ? 'The last qualifying review FAILED: present its findings to the person, who decides what is fixed. A failed review alone does not authorize fixes, more scope or changes to the track.'
              : 'No qualifying review yet: a worker\'s done waits for one.'
        }`
      : s.review
        ? 'Review: not required for this step.'
        : '',
    s.lowered
      ? `Review lowered by the person: ${loweredText(s)}. This step passes a weaker check than it was laid out for; only the person changes it.`
      : s.reviewSetBy
        ? 'Review policy set by the person: only they change it (agents cannot raise or lower it).'
        : '',
    s.findingsOpen
      ? `Passed with findings${s.passedReview?.followUps ? ` (${s.passedReview.followUps} follow-up${s.passedReview.followUps === 1 ? '' : 's'} filed)` : ''}: fixes made after that review have not been reviewed again.`
      : '',
    // Review comes after done: a reviewer cannot record a pass of work nobody reported.
    s.review?.required && s.reportedAt === undefined && s.status !== 'done' && s.status !== 'skipped' && s.status !== 'moved'
      ? 'Review comes after done: as soon as the work is ready for review — before any push or merge — report it with roadmap done (say in it that it waits for review). Until then no reviewer can record a pass.'
      : '',
    ...(s.reviewRounds ?? s.reviews).map((r, i) => {
      const said = declaredText(r)
      const short = declaredShort(s.review, r)
      return `  round ${i + 1}, review by ${r.actor}${r.via === 'declared' ? ' (declared, unverified)' : ''}${r.noSecondModel ? ' (no second model: a fresh chat\'s review)' : ''}: ${r.verdict}${
        s.reportedAt === undefined ? ' (of work not reported done)' : r.at <= s.reportedAt ? ' (of earlier work)' : ''
      }${said ? ` [${said}]` : ''}${short ? ` ⚠ ${short}` : ''}${r.evidence ? ` — ${r.evidence}` : ''}${r.note ? ` (${r.note})` : ''}${nothingBlocks(r) ? '\n    ⚠ failed, yet none of its findings blocks: the person decides' : ''}${(r.findings ?? []).map(f => `\n    · ${findingText(f)}`).join('')}`
    }),
    s.review?.required && s.status !== 'done' && s.status !== 'skipped' && s.status !== 'moved' ? `For the reviewer. ${BLOCKING_RULE}` : '',
    s.blockedBy.length ? `Waits on:\n${s.blockedBy.map(r => `  ${ref(r)}`).join('\n')}` : '',
    dependents.length
      ? `Unblocks:${s.unblocks ? ` ${s.unblocks} open step${s.unblocks === 1 ? ' waits' : 's wait'} on it, down the chain` : ''}\n${dependents.map(x => `  ${x}`).join('\n')}`
      : '',
    s.evidence ? `Last evidence: ${s.evidence}` : '',
    s.note ? `Last note: ${s.note}` : '',
    (s.history?.length ?? 0) > 1
      ? `History of evidence and notes, newest first:\n${[...s.history!]
          .reverse()
          .map(h => `  ${new Date(h.at).toISOString().slice(0, 16).replace('T', ' ')} ${h.by}${h.status ? ` (${h.status})` : ' (note)'}: ${[h.evidence, h.note].filter(Boolean).join(' — ')}`)
          .join('\n')}`
      : '',
    s.lastBy && s.lastAt ? `Last moved by: ${s.lastBy}` : '',
    ...board.sessions
      .filter(x => x.isLive && x.id !== me && x.focus === `${track}/${id}`)
      .map(x => `Another chat holds this step right now: "${x.title}" — coordinate with the person before working on it too.`),
    'When you finish: roadmap done with what shipped, the evidence, and any follow-ups.',
  ]
  return lines.filter(Boolean).join('\n')
}

/** The track's progress over the steps that count: backlog, skipped and moved steps are set aside. */
/**
 * Done is done: every step finished, skipped or moved, whatever was decided on the way — or the person
 * declared the track done themselves.
 */
/**
 * A step whose move the person confirmed, its obligation living on in a step that exists: it is no longer
 * shown in its old track (the step it went to says it also answers for it). It stays in the journal, its ref
 * still resolves, and its dependents wait on where it went. A proposed move, or one whose chain broke, shows.
 */
export function movedAway(s: Pick<RoadmapStep, 'status' | 'movedFinal'>): boolean {
  return s.status === 'moved' && !!s.movedFinal
}

/** One item of a project's backlog: a step set aside, whichever track it lies in, and the label it shows under. */
export type BacklogItem = { t: RoadmapTrack; s: RoadmapStep; label: string }

/**
 * The backlog of the board's project: one list, not one per track. Every step set aside and still to do — in
 * an open track, one on hold, or one already closed — most important first; a track set aside whole keeps its steps to itself.
 * An item shows under its label, else the name of the track it lies in.
 */
export function backlogItems(board: Pick<RoadmapBoard, 'tracks'>): BacklogItem[] {
  return board.tracks
    .filter(t => !t.backlog)
    // Done or skipped is decided: such a step stays where it is, out of what is left to schedule.
    .flatMap(t => t.steps.filter(s => s.backlog && !movedAway(s) && s.status !== 'done' && s.status !== 'skipped').map(s => ({ t, s, label: s.label ?? t.name })))
    .sort((a, b) => byPriority(a.s, b.s))
}

/** Backlog items by label, labels in the order they first show (most important item first). */
export function byLabel(items: BacklogItem[]): { label: string; items: BacklogItem[] }[] {
  const groups = new Map<string, BacklogItem[]>()
  for (const i of items) groups.set(i.label, [...(groups.get(i.label) ?? []), i])
  return [...groups].map(([label, list]) => ({ label, items: list }))
}

export function trackDone(track: RoadmapTrack): boolean {
  if (track.doneByPerson) return true
  const { done, total } = progress(track)
  return total > 0 && done === total
}

export function progress(track: RoadmapTrack): { done: number; total: number } {
  const active = track.steps.filter(s => !s.backlog && s.status !== 'skipped' && s.status !== 'moved')
  return { done: active.filter(s => s.status === 'done').length, total: active.length }
}

/** What the model reads at a session's start and from the status tool. */
export function summary(whole: RoadmapBoard, opts: { open?: number; project?: string } = {}): string {
  if (whole.tracks.length === 0) return 'The roadmap has no tracks yet.'
  // A chat sees its own project's tracks (and those nobody placed); the others get one line.
  const board = forProject(whole, opts.project)
  const lines: string[] = []
  const here = opts.project && opts.project !== '*' ? (whole.projects ?? []).find(p => p.key === opts.project) : undefined
  if (here) lines.push(`Project: ${here.name}`)
  if (!board.tracks.some(x => !x.archived)) lines.push('- no tracks in this project yet')
  for (const t of board.tracks.filter(x => !setAside(x))) {
    const { done, total } = progress(t)
    const chain = [t.next ? `next: ${t.next}` : '', (t.longest ?? 0) > 1 ? `longest open chain: ${t.longest} steps` : ''].filter(Boolean)
    lines.push(`- ${t.priority ? `${t.priority} ` : ''}${t.name} — ${t.title}: ${done}/${total} done${chain.length ? ` (${chain.join('; ')})` : ''}`)
    // Open work, most important first: what a new session should pick up.
    const open = t.steps.filter(s => s.status !== 'done' && s.status !== 'skipped' && s.status !== 'moved' && !s.backlog).sort(byPriority)
    for (const s of open.slice(0, opts.open ?? 6)) {
      const why =
        s.status === 'blocked'
          ? ` (blocked by ${s.blockedBy.map(r => `${r}${externalNote(board, r, t.name)}`).join(', ')})`
          : s.status === 'awaiting'
            ? s.proposed === 'skipped'
              ? ` (a skip awaits the person: ${s.skipReason ?? 'no reason'})`
              : s.proposed === 'moved'
                ? ` (a move to ${s.movedTo ?? '?'} awaits the person: ${s.moveReason ?? 'no reason'})`
                : s.reviewPending
                ? s.reviewState === 'failed'
                  ? ' (review failed: its findings go to the person to decide)'
                  : ' (waits for its review)'
                : s.reviewState === 'reviewed'
                  ? ` (reviewed by ${s.passedReview?.actor ?? 'another model'}: ${s.passedReview?.verdict ?? 'pass'} — the person confirms)`
                  : ' (awaiting the person)'
            : s.stale
              ? ' (stale: running, but nobody has been on it for hours — take it over or ask)'
              : ''
      const rv =
        s.review?.required && s.reviewState !== 'satisfied' && s.reviewState !== 'reviewed'
          ? ` [${policyText(s.review)}${s.review.independence === 'cross-model' && board.secondModel?.off ? ': no second model here, a fresh chat reviews' : s.review.independence === 'cross-model' && s.implementer ? `: reviewer ≠ ${family(s.implementer.actor)}` : ''}${s.reviewState === 'failed' ? '; last review failed' : ''}]`
          : ''
      const carries = s.carries?.length ? ` [also answers for ${s.carries.join(', ')}]` : ''
      const opens = s.unblocks ? ` [unblocks ${s.unblocks}]` : ''
      lines.push(`    ${ICONS[s.status]} ${s.priority ? `${s.priority} ` : ''}${t.name}/${s.id} ${s.title}${s.checkpoint ? ' [checkpoint]' : ''}${s.addedBy ? ' [added by the person]' : ''}${rv}${carries}${opens}${why}`)
    }
    if (open.length > (opts.open ?? 6)) lines.push(`    … ${open.length - (opts.open ?? 6)} more open`)
    const skipped = t.steps.filter(s => s.status === 'skipped')
    if (skipped.length) {
      lines.push(`    skipped (decided not to do): ${skipped.map(s => `${t.name}/${s.id} — ${s.skipReason ?? 'no reason'}`).join('; ')}`)
    }
    // A confirmed move shows only where it went; a broken one stays here, to be seen to.
    const moved = t.steps.filter(s => s.status === 'moved' && !movedAway(s))
    if (moved.length) {
      lines.push(
        `    moved (obligation handed to another step): ${moved.map(s => `${t.name}/${s.id} → ${s.movedFinal ?? `${s.movedTo ?? '?'} (chain broken)`}${s.moveReason ? ` — ${s.moveReason}` : ''}`).join('; ')}`,
      )
    }
  }
  // One backlog for the project, not one per track.
  // Every project at once: each item under its project too, so two projects' backlogs never mix.
  const several = !here && new Set(board.tracks.map(t => t.project)).size > 1
  const items = backlogItems(board).map(i =>
    several ? { ...i, label: `${(whole.projects ?? []).find(p => p.key === i.t.project)?.name ?? 'no project'} · ${i.label}` } : i,
  )
  if (items.length) {
    lines.push(
      `- backlog of the ${several ? 'projects' : 'project'} (${items.length}; set aside, not to work on unless asked — when the person asks, take puts an item into a track):`,
    )
    for (const g of byLabel(several ? [...items].sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)) : items)) {
      lines.push(`    ${g.label}: ${g.items.map(i => `${i.s.priority ? `${i.s.priority} ` : ''}${i.t.name}/${i.s.id}`).join(', ')}`)
    }
  }
  const elsewhere = opts.project && opts.project !== '*' ? (whole.projects ?? []).filter(p => p.key !== opts.project && p.tracks > 0) : []
  if (elsewhere.length) {
    lines.push(
      `- other projects (not this chat's; roadmap status with all shows them): ${elsewhere.map(p => `${p.name} (${p.tracks} track${p.tracks === 1 ? '' : 's'})`).join(', ')}`,
    )
  }
  const archivedTracks = board.tracks.filter(x => x.archived)
  const closed = archivedTracks.filter(trackDone)
  const abandoned = archivedTracks.filter(x => !trackDone(x))
  if (closed.length) lines.push(`- done tracks the person closed (not to work on): ${closed.map(x => x.name).join(', ')}`)
  if (abandoned.length) {
    lines.push(`- abandoned tracks (started, then dropped by the person; not to work on): ${abandoned.map(x => x.name).join(', ')}`)
  }
  const heldTracks = board.tracks.filter(x => x.hold && !x.archived)
  if (heldTracks.length) {
    lines.push(`- tracks on hold (waiting on purpose, not to work on unless asked): ${heldTracks.map(x => `${x.name} (resume when: ${x.hold})`).join('; ')}`)
  }
  const shelvedTracks = board.tracks.filter(x => x.backlog && !x.hold && !x.archived)
  if (shelvedTracks.length) {
    lines.push(`- tracks in backlog (set aside whole, not to work on unless asked): ${shelvedTracks.map(x => x.name).join(', ')}`)
  }
  return lines.join('\n')
}

export const WINDOW_MS: Record<RoadmapWindow, number> = {
  '1h': 3_600_000,
  '24h': 86_400_000,
  '7d': 7 * 86_400_000,
  all: Number.POSITIVE_INFINITY,
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h}h ${m % 60}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

/** One row of the timeline: where in [t0, t1] the span sits, `width` cells wide. */
export function timelineBar(
  t0: number,
  t1: number,
  start: number | undefined,
  end: number | undefined,
  width: number,
): { before: string; bar: string; after: string } {
  const empty = { before: '·'.repeat(Math.max(0, width)), bar: '', after: '' }
  if (start === undefined || width < 4 || (end !== undefined && end < t0)) return empty
  const span = Math.max(1, t1 - t0)
  const from = Math.min(width - 1, Math.max(0, Math.floor(((start - t0) / span) * width)))
  const to = Math.min(width, Math.max(from + 1, Math.ceil((((end ?? t1) - t0) / span) * width)))
  return { before: '·'.repeat(from), bar: '━'.repeat(to - from), after: '·'.repeat(width - to) }
}

export function progressBar(done: number, total: number, width: number): string {
  if (total === 0 || width <= 0) return '░'.repeat(Math.max(0, width))
  const full = Math.round((done / total) * width)
  return '█'.repeat(full) + '░'.repeat(width - full)
}

/** `Bash: npm test`, `Read: register.tsx`: one short line for a tool call. */
export function describeCall(e: Record<string, unknown>): string {
  const tool = String(e.tool ?? '').replace(/^mcp__([^_]+)__/, '$1 ')
  const pick = ['description', 'command', 'file_path', 'pattern', 'query', 'url', 'path', 'prompt']
    .map(k => e[k])
    .find(v => typeof v === 'string' && v.trim()) as string | undefined
  if (!pick) return tool
  const arg = /[\\/]/.test(pick) && !pick.includes(' ') ? (pick.split(/[\\/]/).pop() ?? pick) : pick
  const one = arg.replace(/\s+/g, ' ').trim()
  return `${tool}: ${one.length > 40 ? one.slice(0, 39) + '…' : one}`
}

// ── Days: what happened when ─────────────────────────────────────────────

const DAY_MS = 86_400_000
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The local day number of `at`, `offsetMin` the host's UTC offset in minutes. */
export function dayOf(at: number, offsetMin: number): number {
  return Math.floor((at + offsetMin * 60_000) / DAY_MS)
}

export function dayLabel(day: number, today: number): string {
  if (day === today) return 'Today'
  if (day === today - 1) return 'Yesterday'
  const d = new Date(day * DAY_MS)
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

export function clock(at: number, offsetMin: number): string {
  const d = new Date(at + offsetMin * 60_000)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** `14:02` today, `yesterday`, `3d ago`, `13 Oct` further back. */
export function when(at: number, now: number, offsetMin: number): string {
  const today = dayOf(now, offsetMin)
  const day = dayOf(at, offsetMin)
  if (day === today) return clock(at, offsetMin)
  if (day === today - 1) return 'yesterday'
  if (today - day < 7) return `${today - day}d ago`
  const d = new Date(day * DAY_MS)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

export type DayEntry = {
  at: number
  kind: 'done' | 'started' | 'failed' | 'awaiting' | 'skipped' | 'moved' | 'session' | 'agent'
  text: string
  track?: string
}

export type Day = { day: number; label: string; done: number; entries: DayEntry[] }

/** Every day with activity, newest first: steps finished or started, sessions and agents. */
export function days(board: RoadmapBoard, now: number, offsetMin: number, limit = 14): Day[] {
  const today = dayOf(now, offsetMin)
  const byDay = new Map<number, DayEntry[]>()
  const add = (at: number | undefined, entry: Omit<DayEntry, 'at'>) => {
    if (at === undefined) return
    const day = dayOf(at, offsetMin)
    if (today - day >= limit) return
    byDay.set(day, [...(byDay.get(day) ?? []), { ...entry, at }])
  }
  for (const t of board.tracks) {
    for (const s of t.steps) {
      const label = `${t.name}/${s.id} ${s.title}`
      if (s.status === 'done') add(s.endedAt, { kind: 'done', text: label, track: t.name })
      if (s.status === 'failed') add(s.endedAt, { kind: 'failed', text: label, track: t.name })
      if (s.status === 'skipped') add(s.endedAt, { kind: 'skipped', text: `${label} — ${s.skipReason ?? ''}`, track: t.name })
      if (s.status === 'moved') add(s.endedAt, { kind: 'moved', text: `${label} → ${s.movedFinal ?? s.movedTo ?? '?'}`, track: t.name })
      if (s.status === 'awaiting') add(s.lastAt, { kind: 'awaiting', text: label, track: t.name })
      if (s.startedAt !== undefined && dayOf(s.startedAt, offsetMin) !== dayOf(s.endedAt ?? -1, offsetMin)) {
        add(s.startedAt, { kind: 'started', text: label, track: t.name })
      }
    }
  }
  // A session's start belongs to the project it started in.
  for (const s of board.sessions) {
    const began = s.startProject ?? s.project
    if (!board.scope || !began || began === board.scope) add(s.startedAt, { kind: 'session', text: s.title, track: s.track })
  }
  for (const a of board.agents) add(a.startedAt, { kind: 'agent', text: a.description, track: a.track })
  return [...byDay]
    .sort((a, b) => b[0] - a[0])
    .map(([day, entries]) => ({
      day,
      label: dayLabel(day, today),
      done: entries.filter(x => x.kind === 'done').length,
      entries: entries.sort((a, b) => b.at - a.at),
    }))
}

/** Steps a track finished on each of the last `count` days, oldest first. */
export function doneSeries(board: RoadmapBoard, now: number, offsetMin: number, count = 14, track?: string): number[] {
  const today = dayOf(now, offsetMin)
  const out = new Array<number>(count).fill(0)
  for (const t of board.tracks) {
    if (track && t.name !== track) continue
    for (const s of t.steps) {
      if (s.status !== 'done' || s.endedAt === undefined) continue
      const back = today - dayOf(s.endedAt, offsetMin)
      if (back >= 0 && back < count) out[count - 1 - back] = (out[count - 1 - back] ?? 0) + 1
    }
  }
  return out
}

// ── Copy: a track as Markdown ────────────────────────────────────────────

export function trackMarkdown(track: RoadmapTrack, now: number, offsetMin: number, board?: RoadmapBoard): string {
  const { done, total } = progress(track)
  const lines = [`## ${track.title} — ${total ? Math.round((done / total) * 100) : 0}% (${done}/${total})`, ...(track.hold ? ['', `On hold — resume when: ${track.hold}`] : []), '']
  for (const p of track.phases) {
    const own = track.steps.filter(s => p.stepIds.includes(s.id) && !movedAway(s))
    const own2 = own.filter(s => !s.backlog)
    if (own2.length === 0) continue
    lines.push(`### ${p.name} (${own2.filter(s => s.status === 'done').length}/${own2.length})`)
    for (const s of own2) {
      const box = s.status === 'done' ? '[x]' : s.status === 'skipped' ? '[-]' : s.status === 'moved' ? '[>]' : '[ ]'
      const tags = [
        s.status === 'skipped'
          ? `skipped: ${s.skipReason ?? 'no reason'}`
          : s.status === 'moved'
            ? `moved to ${s.movedFinal ?? `${s.movedTo ?? '?'} (chain broken)`}${s.moveReason ? `: ${s.moveReason}` : ''}`
            : s.status !== 'done' && s.status !== 'todo'
              ? s.status
              : '',
        s.carries?.length ? `also answers for ${s.carries.join(', ')}` : '',
        s.checkpoint ? 'checkpoint' : '',
        s.addedBy ? 'added by you' : '',
        s.status === 'blocked' ? `waits on ${s.blockedBy.map(r => `${r}${board ? externalNote(board, r, track.name) : ''}`).join(', ')}` : '',
        s.evidence ?? '',
        s.note ?? '',
        s.lastAt && s.status !== 'todo' ? when(s.lastAt, now, offsetMin) : '',
      ].filter(Boolean)
      lines.push(`- ${box} ${s.priority ? `**${s.priority}** ` : ''}${track.name}/${s.id} ${s.title}${tags.length ? ` — ${tags.join('; ')}` : ''}`)
      if (s.why) lines.push(`  - why: ${s.why}`)
      if (s.scope) lines.push(`  - scope: ${s.scope}`)
      if (s.doneWhen) lines.push(`  - done when: ${s.doneWhen}`)
      if (s.review?.required) {
        lines.push(
          `  - review: ${policyText(s.review)}${s.reviews.length ? `; ${s.reviews.map(r => `${r.actor} ${r.verdict}${declaredText(r) ? ` (${declaredText(r)})` : ''}`).join(', ')}` : '; none yet'}${s.findingsOpen ? '; fixes after the findings not reviewed again' : ''}`,
        )
      }
      if (s.lowered) lines.push(`  - review lowered by you: ${loweredText(s)}`)
    }
    lines.push('')
  }
  // A track set aside whole keeps its backlog; any other's items are in the project's backlog.
  const shelved = track.backlog ? track.steps.filter(s => s.backlog && !movedAway(s)).sort(byPriority) : []
  if (shelved.length) {
    lines.push(`### Backlog (${shelved.length})`)
    for (const s of shelved) {
      lines.push(`- [ ] ${s.priority ? `**${s.priority}** ` : ''}${track.name}/${s.id} ${s.title}${s.status !== 'todo' ? ` — ${s.status}` : ''}`)
    }
  }
  return lines.join('\n').trim()
}

/** What a tab of the pane shows, as Markdown: Tracks, Backlog, Done or Days (what the Copy in its header copies). */
export function viewMarkdown(board: RoadmapBoard, view: string, now: number, offsetMin: number): string {
  if (view === 'days') {
    const mark: Record<DayEntry['kind'], string> = { done: '✓', started: '◐', failed: '✗', awaiting: '◆', skipped: '⊖', moved: '↪', session: '●', agent: '⚙' }
    const out = days(board, now, offsetMin).map(d =>
      [`## ${d.label}${d.done ? ` — ${d.done} done` : ''}`, '', ...d.entries.map(e => `- ${mark[e.kind]} ${e.text}`)].join('\n'),
    )
    return out.join('\n\n') || 'Nothing in the last two weeks.'
  }
  if (view === 'backlog') {
    const whole = board.tracks.filter(t => t.backlog && !t.hold && !t.archived)
    const parts = [
      ...byLabel(backlogItems(board)).map(g =>
        [`## ${g.label} (${g.items.length})`, '', ...g.items.map(({ t, s }) => `- ${s.priority ? `**${s.priority}** ` : ''}${t.name}/${s.id} ${s.title}`)].join('\n'),
      ),
      ...whole.map(t => trackMarkdown(t, now, offsetMin, board)),
    ]
    return parts.join('\n\n') || 'The backlog is empty.'
  }
  if (view === 'hold') {
    return board.tracks.filter(t => t.hold && !t.archived).map(t => trackMarkdown(t, now, offsetMin, board)).join('\n\n') || 'No track is on hold.'
  }
  if (view === 'done') {
    const closed = board.tracks.filter(t => t.archived && trackDone(t))
    const abandoned = board.tracks.filter(t => t.archived && !trackDone(t))
    const parts = [
      ...(closed.length ? ['# Done', ...closed.map(t => trackMarkdown(t, now, offsetMin, board))] : []),
      ...(abandoned.length ? ['# Abandoned', ...abandoned.map(t => trackMarkdown(t, now, offsetMin, board))] : []),
    ]
    return parts.join('\n\n') || 'Nothing closed yet.'
  }
  return board.tracks.filter(t => !setAside(t)).map(t => trackMarkdown(t, now, offsetMin, board)).join('\n\n')
}

export function boardMarkdown(board: RoadmapBoard, now: number, offsetMin: number): string {
  return board.tracks.filter(t => !t.archived).map(t => trackMarkdown(t, now, offsetMin, board)).join('\n\n')
}
