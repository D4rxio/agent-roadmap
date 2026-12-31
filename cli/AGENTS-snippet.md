## Shared roadmap

A roadmap shared with every Claude Code session on this machine lives in `~/.claude/roadmap`. Read and
update it with the `roadmap` CLI; never edit its files by hand.

```
R="node ~/.claude/mods/roadmap/cli/roadmap.mjs"
```

- **At the start of a task**, run `$R status` to see this project's tracks (the repository you run it in),
  the open steps in priority order (P0 first), what is blocked, what is in the backlog, and which chats are
  working on what. `$R status --all` shows every project.
- **Before working on a step**, read its brief: `$R step <track>/<id>` (why, scope, done when, what it
  waits on and unblocks). If it says another chat holds the step, ask the person before taking it.
- **When you start**, mark it: `$R mark <track>/<id> running`.
- **When you finish**, close it with a report:
  `$R done <track>/<id> --shipped "what was delivered" --evidence "tests, commit, PR" --follow-up "title:P2"`.
  Follow-ups go to the backlog; the person decides when they are worked on. A follow-up takes any review
  unless you raise it (`$R edit <ref> --review …`): it does not inherit the track's.
- **Later news about a step** (the PR merged, a fix landed): `$R mark <track>/<id> --evidence "…"` (or
  `--note`) with no status adds it to the step's history, with its date; status and review stay as they
  are. Never report `done` again for that — a new done is new work and needs a new review.
- **Coordinator notes**: `$R notes` reads how the project stands and its coordinator's journal, newest first
  (`--skip n` for older entries). Read only: the coordinator chat writes them with its own tool.
- **For analysis and architecture**: `$R json` gives the whole board; `$R md [track]` gives Markdown;
  `$R mermaid [track] [--out file.md]` gives what waits on what as a Mermaid diagram for a doc or a PR.
  To lay out or re-lay a track, write the plan as JSON and run `$R plan <track> plan.json` — give each
  step `why`, `scope` and `done_when`, mark sign-offs as `checkpoint`, dependencies as `blocked_by`.
  Re-laying keeps statuses and the person's own items; a plan with a dependency loop is refused.
- **One more step, or one correction**: never re-lay a whole track for that. `$R add <track> --title "…"
  --phase "…" --why "…" --scope "…" --done-when "…" [--blocked-by a,b] [--review cross-model:adversarial]
  [--backlog]` puts one step in (the id is generated unless `--id`); nothing else in the track changes, and
  a later plan that leaves it out keeps it. `$R edit <track>/<id> --done-when "…" --blocked-by a,b` changes
  only what you give (title, why, scope, done when, what it waits on; `--blocked-by none` clears it).
  `--review other-session:adversarial` may raise a step's review policy; only the person lowers one, in
  the pane — ask them, with your reason.
- **Done comes before review**: on a step that needs a review, report `$R done` as soon as the work is
  ready for review — before any push or merge — saying it waits for review. A reviewer cannot record a
  pass of work nobody reported done.
- **Reviewing**: when asked to review a step (often another model's work), check it against the step's
  brief, then record the verdict yourself: `$R review <track>/<id> --verdict pass|findings|fail --evidence "what you checked"`,
  with what you did: `--mode adversarial|standard --fresh true|false --ran-tests true|false` (shown beside
  your verdict, so a weaker review shows as one).
  **What blocks**: `fail` only for a finding that leaves the done criteria unmet (`done-when`), breaks what
  worked (`regression`), goes wrong in normal use (`real-use`), or loses data, money or security, even if
  rare (`serious`). Give every finding with `--findings <JSON | file | ->`:
  `[{"title":"…","scenario":"what has to happen","likelihood":"high|medium|low","impact":"…","blocks":"done-when|regression|real-use|serious|no"}]`.
  A `fail` in which nothing blocks is refused: use `findings` — the step passes and those go to the backlog
  by themselves. "Could in theory" with no path to it does not block. After the first round check the fixes and
  what they broke; a new finding in work already reviewed blocks only if serious.
  **Never `mark … running` to review**: running means you work on the implementation — it would reopen
  the work and drop the report you came to review (the CLI refuses it without `--reopen`). To show you
  are on it, `$R review <track>/<id> --start` (writes nothing). Record **every round**, a `fail` included,
  not only the last one; the person sees each round in the pane. A fail's findings go to the person, who
  decides what is fixed: a failed review alone does not authorize fixes, more scope or changes to the track. Findings that need work later go with the review as
  `--follow-up "title[:P1]"` (repeatable): each becomes a follow-up step in the backlog — also after the
  person has accepted the review (record one more round with the same verdict and the follow-ups).
  In a read-only sandbox (claudex-loop runs reviews that way) the CLI cannot write: end with your review
  result as asked, and the host carries it over from your own session log (`$R review … --from-codex`).
  A `fail` is recorded at any time, as a round of the step's history; a `pass` or `findings` only for work
  reported done before it — so the work is reported done before the round meant to close it.
  A step with a cross-model policy needs a review by a different model family for the work last reported
  done (a new done needs a new review); its pass then waits for the person to confirm. The CLI records you as
  `codex` from inside Codex whatever `--actor` says; a bare `--actor` never counts as cross-model.
- **Laying out new steps**: every new step needs a review policy (on the step or as the track's default),
  e.g. `"review": { "required": true, "independence": "cross-model", "mode": "adversarial" }`.
- **Moving a step's obligation**: when its work now belongs to another step, `$R mark <track>/<id> moved --to <track>/<id> --reason "why"`
  proposes handing it over (not done, not skipped: the work is still owed, there). The person confirms;
  then the other step answers for it, its dependents included, under the stricter review policy of the two.
- **Not doing a step**: `$R mark <track>/<id> skipped --reason "why"` proposes leaving it out (not
  blocked, not failed — it will not be done); the person confirms the skip.
- **Priorities and backlog**: `$R mark <track>/<id> --priority P1` or `--backlog true`
  (`<track>/*` for a whole track). The backlog is one per project: `roadmap status` lists it once, by label
  (a topic, else the track an item lies in); `--label topic` files an item. When the person asks for an
  item to be worked on, `$R take <track>/<id> --to <track>` puts it into that track — one action, nothing
  to confirm; it keeps its history, and its old ref still leads to it. A whole track planned but waiting on purpose may be proposed on hold:
  `$R mark <track>/* --hold "resume when …"` (one sentence; `--hold none` proposes resuming it).
  These are proposals: the person's own choice always stands. Asked to
  order the tracks, `$R mark --order a,b,c` proposes an order, first first; nothing moves until the person
  accepts it.
- **No second model**: when the person has said none is at hand (a step's brief says so), a cross-model
  step takes a review from a fresh chat — not the one that did the work.

Rules: you report, the person closes. A checkpoint you mark done waits for the person's confirmation in
the Roadmap pane. Never work on a backlog step, or a track in the backlog or on hold, unless asked.
