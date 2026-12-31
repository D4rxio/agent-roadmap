# Journal format

The roadmap lives in `~/.claude/roadmap/` (override with the `CLAUDE_ROADMAP_DIR` environment variable).
Any tool may read it, and append to it under the same rules, so other agents and scripts can take part.

## Rules

- **Append only.** One event is one new file in `events/`, named `<epoch-ms>-<worker>-<random>.json`.
  Never edit or delete an event file. Nobody rewrites a shared "current state" file, so parallel
  sessions cannot lose each other's updates.
- The board (tracks, steps, sessions, agents) is computed from all events sorted by `at`. The order in
  which files arrive does not matter, and a duplicate changes nothing. Events of the same millisecond are
  ordered by kind (`setting`, `coordinator`, `journal`, `session`, `plan`, `add`, `edit`, `agent`, `agent-end`, `step`, `note`, `triage`, `review`),
  step reports in the order work goes (`todo`, `running`, `blocked`, `failed`, `skipped`, `moved`, `done`), then
  by their JSON text — every reader folds them the same way.
- **A worker reports, the person closes.** A worker's `done` on a `checkpoint` step, or on a step that last
  `failed`, becomes `awaiting` until an event with `"origin": "person"` confirms it.
- `live/<session>.json` is a worker's heartbeat, rewritten by that worker only. A file older than 20 s
  belongs to a worker that stopped. Its optional `focus` (`<track>/<id>`) is the step that worker holds.

## Events

`at` is epoch milliseconds; `session` is the writer's session id.

```json
{"kind":"plan","at":0,"session":"s","track":"api","title":"API v2","actor":"claude",
 "phases":[{"name":"Verify","steps":[{"id":"2.1","title":"Load test","checkpoint":true,"blockedBy":["1.3"]}]}]}
{"kind":"step","at":0,"session":"s","track":"api","id":"2.1","status":"done",
 "evidence":"tests passed","note":"PR 12","origin":"agent","actor":"codex"}
{"kind":"session","at":0,"session":"s","title":"first line of the prompt","actor":"claude"}
{"kind":"agent","at":0,"session":"s","agentId":"a1","description":"#api/2.1 …","type":"Explore","track":"api","step":"2.1"}
{"kind":"agent-end","at":0,"session":"s","agentId":"a1","status":"done"}
{"kind":"add","at":0,"session":"s","track":"api","id":"u1","title":"Test on Safari","origin":"person"}
{"kind":"edit","at":0,"session":"s","track":"api","id":"u1","title":"Test on Safari and Firefox","origin":"person"}
{"kind":"edit","at":0,"session":"s","track":"api","id":"u1","removed":true,"origin":"person"}
{"kind":"triage","at":0,"session":"s","track":"api","id":"2.1","priority":"P1","origin":"person"}
{"kind":"triage","at":0,"session":"s","track":"docs","backlog":true,"origin":"person"}
{"kind":"triage","at":0,"session":"s","track":"docs","archived":true,"origin":"person"}
{"kind":"triage","at":0,"session":"s","track":"*","order":["api","docs"],"origin":"agent"}
{"kind":"setting","at":0,"session":"s","secondModel":false,"origin":"person"}
{"kind":"review","at":0,"session":"codex-1","track":"api","id":"2.1","actor":"codex","verdict":"pass","evidence":"no findings"}
```

- `status`: `todo | running | done | failed | blocked | skipped | moved`. `awaiting` is computed, never written.
  `skipped` needs a `reason`: the step will not be done. It leaves progress and stops blocking its
  dependents. A worker's `skipped` is a proposal that awaits the person; the person's is final.
- `moved` needs `movedTo` (`<track>/<id>`) and a `reason`: the step's obligation is not dropped but handed
  to another step, where it still has to be done. A worker's `moved` is a proposal that awaits the person;
  the person's is final. A moved step leaves progress; its dependents wait on where the obligation ends up
  (moves chain: `a → b → c` ends at `c`) and are free once that step is done or skipped. A chain that loops
  or ends at a step that no longer exists ends nowhere, so its dependents stay blocked. The end of a chain
  answers for every step moved along it, review policy included: it is held to the strictest policy among
  them — a source that has since left the plan included — so moving work is no way around its review.
  A confirmed move stands until the person's own word changes it: a worker's later report on the moved
  step (a `done`, an agent's end) is ignored. A `moved` without `movedTo` is ignored. Writers check a move
  when it is proposed and again when the person confirms it (the target must still exist and must not lead
  back through confirmed moves); a proposal that no longer stands is shown with why, and cannot be confirmed.
  Once confirmed, with its chain ending at a step that exists, a moved step is shown only where it went: the
  pane (Tracks, Backlog, Chains), the summary sessions read and Markdown leave it out of its old track. Its
  ref still answers (`roadmap step` says where it went); a broken chain stays in view.
  The journal takes no locks, so two confirmations written at once can still close a loop; such a move
  ends nowhere (its dependents stay blocked) and readers show it to the person, who undoes one.
- Plan steps may carry `why`, `scope` and `doneWhen` (the step's brief); a plan whose `blockedBy`
  closes a loop must not be written.
- **Review policy.** A plan may carry `review` for the whole track, a step its own:
  `{ "required": true, "independence": "any" | "other-session" | "cross-model", "mode": "standard" | "adversarial" }`.
  `required` must be stated (`true` or `false`); `{}` is not a policy. `cross-model` means the reviewer is a
  different model family (the leading letters of `actor`, lower-cased: `claude-opus`, `claude_code` and
  `Claude` are all `claude`) from the implementer — the actor of the last worker `running`/`done` on the
  step. Steps new to a track must have a policy (their own or the track's); `{ "required": false }` opts
  out on purpose. A plan never lowers the policy a step has been under — its own or its track's, even
  after the step left a plan and came back: each part (required, independence, mode) is held at the
  strictest it ever was, however the step comes back (a plan, an `add`, an edit). A plan can raise it. A
  re-laid plan that omits `review` keeps what is in force.
- A policy is read failing closed: an object that does not say `"required": false` requires a review, a
  missing or unknown `independence` is `cross-model`, a missing or unknown `mode` is `standard`. Writers
  store that normal form (`{ "required": true, "independence": …, "mode": … }` or `{ "required": false }`).
- A worker's `done` on a step whose policy requires a review stays `awaiting` until a `review` meets the
  policy with `pass` or `findings`. A review reviews the work last reported done: it counts only if written
  strictly after the worker's latest `done`, while no `running` has reopened the work (a `running` in the
  same millisecond as the `done` counts as reopening it). Each new `done` is new work and needs a new
  review. A qualifying `fail` keeps it out; of qualifying reviews in the same millisecond a `fail` wins.
  The person's own `done` is final.
- **A cross-model pass never closes a step by itself.** It leaves the step `awaiting` the person, with
  the review shown (who, verdict, `via`, evidence); the person's confirm closes it. On one machine and
  account no agent can prove which model wrote a review — `codex sandbox` runs any command exactly as a
  Codex session would, and the implementer's own reports are no better attested — so the person is the
  one who vouches. `any` and `other-session` policies close on a qualifying pass as before.
- A worker's `running` on a step whose work is reported done and waiting reopens that work (the report
  stops counting; the writer becomes its implementer). Writers refuse it unless asked to reopen on
  purpose; a reviewer records a `review` instead, and "I am reviewing" is a chat's activity (its live
  file), never an event.
- A review is written by the reviewer itself, under its own `session` and `actor`, with `via` saying how
  the actor was established: `claude-code` (the mod's own tool, run by the host), `process` (the CLI found
  the nearest Codex or Claude process above it), `codex-sandbox` (inside Codex's sandbox, where the process
  tree cannot be read, `$CODEX_SANDBOX`), `codex-session` (carried over by the host with `--from-codex` from
  Codex's own session log, for a Codex run that could not write; `session` is Codex's session id and `at` is
  when it finished) or `declared` (`--actor`, nothing behind it). A `fail` may be written at any time — a
  round of the step's history that changes nothing — while a `pass` or `findings` is written only after the
  work it reviews was reported done. A `declared` review
  never satisfies `cross-model`; reviews written before `via` existed still count. The CLI never records a
  review as Claude — Claude reviews through its own tool. This keeps identities from being mixed up by
  accident; it does not prove them, which is why a cross-model pass waits for the person.
- A `review` may carry `findings`: `{ title, scenario, likelihood: high|medium|low, impact, blocks }`, where
  `blocks` is the ground it blocks on — `done-when`, `regression`, `real-use`, `serious` — or `no` (`yes` in a
  review carried over from Codex, which names no ground). Writers refuse a `fail` in which no finding blocks,
  and `real-use` with a low likelihood; readers take reviews without `findings` as they are.
- A `review` may say what the reviewer did: `mode` (`standard` | `adversarial`), `fresh` (came without the
  implementation's context) and `ranTests` (ran tests or mutations), and `followUps`, how many follow-up
  steps it filed. They are declarations, shown beside the verdict and never checked; a review that declares
  less than the `adversarial` mode its policy asks is pointed out, not refused. A pass with `findings`
  shows as findings whose fixes were not reviewed again until a later round passes.
- `archived` (track-level `triage`, the person's only) puts a track away; a later `archived: false` brings it back.
  Put away with every step done, skipped or moved, it is done; otherwise abandoned.
- `rank` (track-level `triage`, the person's only) places a track in the list: tracks sort by it, lowest
  first; a track without one ranks by when it was created.
- `order` (a `triage` with `track: "*"`) is an order of tracks, first first. An agent's is a proposal that
  waits for the person; the person's own puts those tracks in that order among the places they hold, and an
  empty list rejects the proposal. The latest proposal stands until the person's next `order`.
- `setting` (the person's only) holds settings for the whole roadmap: `secondModel: false` says no second
  model family is at hand, so a review by another session counts for a cross-model policy while it stands
  (at the time of the review); such a pass is marked as one. `secondModel: true` takes it back.
  `projectOrder: [<project key>, …]` is the person's order of projects in the pane; the latest stands, and
  projects it leaves out follow it. An agent's `setting` is ignored.
- `done` (track-level `triage`, the person's only, sent with `archived: true`) closes a track as done whatever
  its steps say; `done: false` takes that back (sent when the person abandons or reopens a track).
- **Projects.** `session`, `plan` and live files may carry `project`: the folder of the main repository the
  writer works in (found through git's common dir, so every worktree of one repository is one project;
  outside git, the working folder). A track's project is, in order: the person's track-level `triage` with
  `project` (a key, or `null` for none — the person's word only); else the project of the `plan` that
  created the track (a later plan never sets it);
  else the project most of the track's `plan`/`step`/`add`/`review` events came from (by their session's
  project); else none. A track in no project shows in every project. Readers show a chat its own project
  by default — its tracks, and the sessions and agents working in it (a session that never said where it
  works shows everywhere, like an unplaced track); `blocked_by` across projects is allowed and is shown
  as such (in every view, and in Markdown). A session's project is a timeline of what it said and when (its `session`
  events and live files): it works now where it said last, by time; an event, or an agent, belongs to the
  project its session was in at that moment, so a session that moves to another repository leaves its
  past where it happened. A project key is never empty: `/` stays `/`. A folder that is no project — under
  `.claude` or `.codex`, a Codex chat folder (`Documents/Codex/<date>/…`), anything under `/tmp`,
  `/private/tmp` or `/var/folders` — is read as no `project` at all, wherever it is written (a person's
  placement there included, so the place before it stands).
- Ids added at run time (the person's items, follow-ups) take a prefix and a short random part
  (`u7k2qx`, `fvyhmi`), so two writers never pick the same one.
- A `plan` re-laid for a track replaces that track's layout; steps with the same id keep their status.
- `add` and `edit` are laid over every plan: an added step (the person's, or an agent's `add`) survives a
  re-laid track (back into its phase, or "Your items", if the plan leaves it out); the person's keeps its
  "added by you" mark. An `add` may carry the brief a plan step has — `checkpoint`, `blockedBy`, `why`,
  `scope`, `doneWhen`, `review` (a floor, as a plan's) — and an `edit` may change `title`, `why`, `scope`,
  `doneWhen` and `blockedBy` (an empty string or list clears it). Per field the latest word wins, a
  plan's included; a removal holds until a later plan lays the step out again.
- An `edit` may carry `review` (and `reason`). An agent's is a floor, as a plan's: it can only raise the
  policy (writers refuse a lowering). The person's sets the step's policy as said — lowering included — and
  stands until the person's next word: no plan, agent edit, `add` or move raises it back. Where it is lower
  than what the step would be under otherwise, readers show it as lowered (from, to, reason, when) for as
  long as it stands, a closed step included.
- `note` (`evidence` and/or `note`, no status) adds to a step's history and nothing else: it changes
  neither its status nor its review state (a review still counts for the work last reported done). Readers
  keep every piece of evidence and every note — from step reports and from notes — with its date, oldest
  first; the latest is the step's evidence.
- A follow-up an agent files (with `done` or `review`) carries its own `review`: any reviewer, unless the
  writer names one. It does not take the track's default.
- `triage` is planning, not execution: `priority` is `P0` (most urgent) … `P3`, `null` clears it;
  `backlog: true` sets a step aside (or, with no `id`, a whole track): it keeps its status but leaves
  progress and the next-work list. Readers show the steps set aside, and still to do, as one backlog per
  project, whatever track they lie in (open, on hold or closed); a track set aside whole keeps its own.
  `label: "<topic>"` on a step files it under that topic in the backlog (`null` clears it; absent, the
  track's name stands for it). `hold: "<when to resume>"` (a whole track, no `id`) puts a track on
  hold until that condition: its steps keep their states but leave the open list and next work; `hold: null`
  resumes it. Per field the person's latest word wins; an agent's applies only where the person has said
  nothing.

## Coordinator notes

```json
{"kind":"coordinator","at":0,"session":"s","project":"/repos/alpha","holder":"s","origin":"person"}
{"kind":"journal","at":0,"session":"s","project":"/repos/alpha","entry":"Release waits for the owner","state":"Two chats open","actor":"claude"}
```

- `coordinator` names the one chat that keeps a project's notes, the person's word only (another `origin` is
  ignored); the latest stands, and `holder: null` takes the role away.
- `journal` adds an `entry`, replaces the `state`, or both. Entries are never changed or removed. Only the holder's tool
  writes it (1000 characters an entry, 1500 for the state). That is a rule for writers, not a lock: readers take every
  `journal` event as it is.

## Taking a step into a track

`take` takes a step — a backlog item, usually — into another track, with an `add` written in the same
millisecond that lays it there:

```json
{"kind":"add","at":0,"session":"s","track":"album","id":"export","title":"Export","origin":"person"}
{"kind":"take","at":0,"session":"s","track":"store","id":"export","to":"album/export","origin":"person"}
```

From then on every event about `store/export` — before the take or after it — is read as about
`album/export`: its status words, notes, reviews, priority and agents go with it, and plans or adds of
`store` no longer lay it there (a later re-laid plan that still lists it included). A `backlog` or `label`
given before the take is spent by it. Steps that waited on the old ref wait on the new one. Takes chain
(`a → b → c` ends at `c`); a take that would lead back to itself is ignored. Writers take into a track that
exists and is not closed, under the step's own id where the track has room for it, else a new one.

## Archive

Loose event files older than a day, once there are more than 200, are moved by a session into one
bundle `archive/<first-at>-<session>-<random>.jsonl`: a header line `{"bundle": 1, "count": N}`, then one
line per event `{"n": "<original file name>", "e": <event>}`. A bundle is written once and never
changed; the loose files are deleted only after the bundle has been read back and counted. Readers count
an event once by its name, and read a bundle again while it has fewer rows than its header says (it is
still being written).
