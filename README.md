# Roadmap — shared planning state for coding agents

[![release](https://img.shields.io/github/v/release/D4rxio/agent-roadmap?label=release)](https://github.com/D4rxio/agent-roadmap/releases)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A lightweight, file-based roadmap that lets multiple agents share the same execution plan, backlog,
priorities, dependencies and progress. Built for parallel Claude Code workflows, but the journal format
is tool-agnostic: any agent or script that can write a JSON file can take part.

Every Claude Code session reads the same state when it starts and writes back what it did; subagents
tick off their own steps; you see the whole picture in a side pane. You no longer have to piece together
what happened across five chats, and a fresh session knows where things stand.

<p align="center"><img src="docs/pane.svg" width="720" alt="The Roadmap pane in Full: the Focus / Full switch, the second-model switch and Copy; the project row; tracks by state (In progress, To do, Backlog, Done) with counts; the List / Days / Chains view and the Manual / Priority sort; the step this chat holds, search, Needs you with a cross-model review to confirm (with what the reviewer declared), a proposed move from a track in the backlog with Confirm move and Reject, and a step unblocked today; an open track whose header counts a lowered review, a step that passed a lowered review with findings not reviewed again, a step's actions open under ⋯ (Done, Priority, Copy, Skip, Review, Backlog), a skipped step, the person's own item, and Working now opened, with older agents hidden"></p>
<p align="center"><sub>Illustration with sample data.</sub></p>

## What's new in 0.14.1

- **Chats go by the name the app shows** — in the pane and the coordinator notes, a chat carries the app's name and
  follows a rename, instead of its first message; `/reload-plugins` no longer renames it.

## What's new in 0.14.0

- **Nothing waiting for you hides in a closed track** — its proposed moves, skips and finishes show in Needs you, and
  answering them leaves the track closed.
- **Confirm a track's proposals together** — several moves, or skips, of one track fold into one line; open it to
  see each with its reason, then **Confirm all**, or answer them one by one.

## What's new in 0.13.2

- **A large journal no longer empties the pane or silences the tools** — what a chat keeps in the app's state no longer
  grows with the journal, and a tool answers even if that state cannot be written.

## What's new in 0.13.1

- **Coordinator notes in a tab of their own** — *Notes*, beside Done, in Focus and in Full; the role is given there.

## What's new in 0.13.0

- **Coordinator notes** — press *Make this chat coordinator* and that chat keeps a short "state now" and a dated
  journal for the project. Every chat can read them, only the coordinator writes. Give the role to a new
  chat and the notes go with your next message, so it takes over where the old one stopped.

## What's new in 0.12.0

- **Open steps stay in sight in a long phase** — three or more closed steps at its top fold into one line
  ("15 closed"); press it to see them. A list cut to fit the pane keeps its open steps first.

## What's new in 0.11.0

- **A review fails only on a finding that blocks** — each finding says how it comes about, how likely it is,
  what it costs and whether it blocks. A `fail` with nothing that blocks is refused; the rest goes to the
  backlog by itself and the step passes. Needs you names what blocks.

## What's new in 0.10.0

- **One backlog per project** — set-aside items lie in one list for the project, filed under a label (a
  topic, or the track they came from) you can narrow the list to. **→ Track** takes an item into any track
  in one press, with its whole history — no move to confirm, no arrow; **Backlog** puts a step back.
  `roadmap status` shows the backlog once for the project.

## What's new in 0.9.1

- **A step moved for good shows only where it went** — once you confirm a move, it leaves its old track,
  the Backlog tab, Chains and what sessions read; a proposed move still shows, and the old ref still answers
  where it went.

## What's new in 0.9.0

- **On hold** — a track planned and wanted but waiting on purpose goes **On hold** with one sentence,
  "Resume when …", shown under its title; its steps keep their states and agents leave them alone until
  **▶ Resume**. An agent may propose a hold; your word stands.
- **Your order of projects** — **← →** in Full move the project shown, the same in every chat; until you
  set one, this chat's project comes first, then the most recently active.
- **Search in Focus too**, and a short notice after an update that no longer gets cut off.

## What's new in 0.8.0

- **Focus or Full** — the pane opens in Focus: the project, the tracks by state, this chat's step, Needs
  you and the list by priority. Full adds Days, Chains, Copy, the sort and Working now; the search is in both.
- **Tracks by state** — **In progress**, **To do**, **On hold**, **Backlog** and **Done**, with counts; a
  track on hold says when to resume it; the backlog is grouped by track and folded; Working now hides agents quiet for a day.
- **No second model at hand** — one switch, yours only: a cross-model step then takes a fresh chat's
  review, and each such pass stays marked **⚖↓ no 2nd model**. Without Codex, Needs you offers it once.
- **An agent proposes, you order** — asked to order the tracks, an agent proposes; **Accept order** or
  **Reject** in Needs you. A step meant to be worked on in a set-aside track is pointed out.
- **Codex reviews from anywhere** — `review --codex-session <id> [--codex-home <dir>]` carries over a Codex
  review run outside claudex-loop, its verdict still read from Codex's own log.

## What's new in 0.7.0

- **Small corrections without re-laying a track** — `add` puts one step in, `edit` changes one step's
  brief; `mark --evidence` with no status records later news (a PR merged) without touching status or
  review, and every piece of evidence is kept with its date.
- **Review on your terms** — ⋯ → **⚖ Review** sets a step's policy; a lowered one (no Codex at hand, a
  fresh Claude chat reviews instead) stays marked **⚖↓** with your reason. Reviewers say what they did
  (adversarial, fresh, tests run); a pass with findings shows its fixes as not reviewed again;
  follow-ups take any review instead of the track's.
- **Nothing waiting for you hides** — a proposed move or skip in a backlog track shows in Needs you, with
  **Confirm move / Confirm skip / Reject**; **▸ Unblocked today** lists steps that just became free.
- **Projects that make sense** — spare folders and scratchpads never become projects; a track moves to
  a project in one press; a project can be removed.
- **A pane that always draws** — long tracks are drawn tighter instead of going blank;
  `/roadmap refresh` redraws without reloading the plugin.

See [CHANGELOG.md](CHANGELOG.md) for everything.

## What's new in 0.6.0

- **Done, Backlog, Abandoned** — a track whose steps are all done says ✓ Done and goes to its own **Done**
  tab; abandoned tracks say where they stopped; you can close a track as done yourself.
- **A calmer list** — tracks keep one order you set (↑ ↓ ⤒), grouped by project; their actions wait under
  **⋯**; a priority shows only once set, in its colour.
- **Search** above the tracks — words in any order, accents ignored, refs included.
- **Reviews** — every round stays visible; a reviewer files findings as follow-ups; a Codex review run
  read-only (claudex-loop) is carried over from Codex's own session log with `--from-codex`.
- **Copy what you see** — the header's Copy follows the tab, and each item in Needs you has its own Copy.

## What's new in 0.5.1

- **Chains, easier to read** — ⤢ Wide opens the diagram in a pane of its own; this chat's step is ringed
  and named; hover a box for its whole title; Show done brings back folded steps.

Full history: [CHANGELOG.md](CHANGELOG.md).

**What it is not:** a project manager. There are no accounts, assignees, sprints, estimates, comments or
boards. It is a small shared state that agents and you both read and write — the plan, what is done,
what is next, what waits on whom — kept as plain JSON files. It aims to stay simple and readable: a
helper for the work, not a tracker. Integrations with issue trackers belong in a separate plugin built
on [the journal format](docs/journal-format.md).

- **Shared across sessions.** Start a new chat for every task: each one reads the roadmap when it starts
  and writes back what it did. Parallel sessions never overwrite each other.
- **Agents tick their own steps.** Put `#<track>/<id>` in a subagent's description (e.g.
  `#api/2.1 Map the endpoints`) and the step gets a green ✓ when the subagent finishes.
- **You stay in charge.** Agents report, you close: a step marked as a checkpoint waits for your
  **Confirm ✓**, and your priorities and backlog decisions always win over an agent's.
- **Memory for your agents.** A new session starts knowing the tracks, the open steps in priority order,
  what is blocked, what is set aside in the backlog, and which chat holds which step.
- **Works beyond Claude Code.** A small CLI gives Codex or any script the same roadmap from a terminal.

## Install

In a Claude Code terminal session:

```
/plugin install roadmap --marketplace D4rxio/agent-roadmap
```

Answer `y` to add the marketplace, then pick a scope. The desktop app's Code tab loads plugins installed
from a terminal at the user scope.

## Use

Ask Claude for a roadmap in plain words:

> lay out a roadmap track for the API work: discovery, implementation, release, with a checkpoint before release

or let it read and update one as it works. The pane opens on its own in the desktop app; anywhere else:

| Command | What it does |
|---|---|
| `/roadmap` | show or hide the pane |
| `/roadmap show`, `/roadmap hide` | open or close the pane |
| `/roadmap refresh` | read the roadmap again and redraw a blank or stale pane, without reloading the plugin |
| `/roadmap copy` | copy the whole roadmap as Markdown |
| `/roadmap band` | show or hide the one-line summary above the prompt |

### The pane

**Focus or Full.** The title row switches between them, and the choice is kept. **Focus** (the default)
shows what matters now: the project, the tracks by state, this chat's step, Needs you and the list, ordered
by priority (the most urgent open step first, then the most open steps), with one line saying how many
chats and agents work now. The search above the list is in both. **Full** adds every view and control: Days and Chains, Copy, the
sort (**Manual** — where you put the tracks — or **Priority**), Working now, and the **⚖ 2nd model** switch.

**Tracks by state.** Below the project row, **In progress** (tracks where some step has started),
**To do** (open tracks where nothing has), **On hold**, **Backlog** and **Done**, each with its count. With nothing
started yet, In progress shows the tracks to do. In Full, **View** shows the open tracks as a **List**, as
**Days** or as **Chains**.

- **Tracks.** One card per workstream: progress bar (done, awaiting you, running, blocked), recent
  momentum ("yesterday +3 · moved 14:02"), the step to pick up next (**▸ next 2.3**: not waiting on
  anything, nobody on it, most urgent then most unblocking) and its longest open chain (**chain 4**, in
  steps — never days), and the steps when expanded, each with how many open steps wait on it (**⇢3**,
  down the chain and across tracks).
  - Click a step's icon to move it ○ → ◐ → ✓.
  - Hover a step for **⋯**: its actions open in a row under it — **Done ✓** (your word, so it also closes
    a checkpoint), **Priority** (pressed in turn: P3 → P2 → P1 → P0), **Copy** (`#track/id title`, ready
    for a prompt), **Pin** (this chat holds it), **Skip** (with a reason: it will not be done), **Backlog**
    (set it aside), **⚖ Review** (its review policy: raise it, or lower it with a reason), and on your
    own items **✎** (rename) and **✕** (remove). A step awaiting a proposed move or skip offers
    **Confirm move → <target>** or **Confirm skip** and **Reject** instead of Done ✓.
  - Click a phase's header to open or close it; phases with work left start open, finished ones closed.
    Three or more closed steps at its top fold into one line ("15 closed"); click it to see them.
  - A pane too big for the engine to draw is drawn tighter: long lists show their first steps and
    "… N more" (the search finds the rest).
  - Hover a track header for **⋯**: its actions open in a row under the title (see below); a finished
    track offers **Close** outright.
  - **+ Add an item** at the bottom of a track adds your own step, marked **✎ you**. Agents may refine
    it, but they never lose it.
  - **⧉ Copy as Markdown** copies one track; the header's **⧉ Copy tracks / backlog / done / days** copies
    what the tab shows.
- **Days** (Full). Steps done per day over the last two weeks, and what happened each day: done, started,
  sessions, agents.
- **Chains** (Full). One track at a time — this chat's by default, the others a click away — as boxes and arrows
  read top to bottom: the road ahead (finished steps that lead to nothing open are folded away), each
  dependency drawn once, the steps of other tracks it touches dashed, the next step outlined, the longest
  open chain in bold, this chat's step ringed in orange and named above the diagram (a text tree in the
  terminal); hover a box for its whole title, **Show done** to see
  the folded steps, and **⤢ Wide** to open the diagram alone in a wide pane (Esc closes it). No dates,
  no time axis. **⧉ Copy as Mermaid** gives the same diagram as a
  ```` ```mermaid ```` block that GitHub, GitLab and Gitea render — paste it into a PR, an issue or a doc.
- **On hold.** A track planned and wanted but waiting on purpose — "after the upload ships", "before a
  second API instance" — goes **On hold** under its **⋯**, with one sentence saying when to resume it; that
  sentence shows under its title (in Focus the track is one line with it). Its steps keep their states, and
  agents do not take them, as with the backlog; **▶ Resume** brings it back. An agent may propose a hold;
  your word stands. On hold and the backlog exclude each other: going to one leaves the other.
- **Moved for good.** A step whose move you confirmed shows only in the track it went to (that step says it
  also answers for it): its old track, the Backlog tab, Chains and what sessions read leave it out. A move
  still proposed shows where it is; rejecting it brings it back; its old ref still says where it went.
- **One backlog per project.** What is set aside lies in one list for the project, not one per track — from
  open tracks, tracks on hold and closed ones alike. Each item shows under its label: a topic you give it
  (**⋯ → 🏷 Label**), else the track it came from; the labels above the list narrow it to one. **→ Track**
  takes an item into any open track of the project in one press: it becomes an ordinary step there, with its
  brief, history, notes, reviews and priority — no arrow, nothing to confirm; its old ref still leads to it,
  and what waited on it waits on it there. **Backlog** on a step puts it back, labelled with its track. A
  track set aside whole keeps its steps with it, as before; done and skipped steps stay where they are.
- **Done, Backlog, Abandoned.** A track is **✓ Done** when every step is done, skipped or moved — done
  is done, whatever was decided on the way — and **Close** puts it in the **Done** tab. You can also close
  one as done yourself, open steps and all. **Backlog** is what will be done later: the project's items by
  label, each group folded until opened (**Open all** / **Close all**), and a track set aside whole as one
  group that says so — and how many of its steps are
  still meant to be worked on, since the list does not show them. **Abandon** drops an unfinished track; it shows where it stopped (`closed at 40%`) under
  Abandoned in the Done tab. **↺ Reopen** and **↺ Resume** bring a track back.
- **A track's actions** wait under **⋯** (shown on hover): Done ✓, Backlog, Abandon, **↑ Up · ↓ Down ·
  ⤒ Top**, Priority, one **⌂ <project>** per place it can go, Copy title — so they never crowd the title out.
- **One order, like a kanban board.** Tracks are grouped under their project (this chat's first, tracks
  in no project last) and, in Full with Manual, stay where you put them, the same in every chat: nothing an
  agent does moves them. An agent may **propose** an order when you ask for one (`mark` with `order`);
  it waits in Needs you — **↕ … proposes an order: a → b → c** — until you **Accept order** (those tracks
  take, in that order, the places they hold) or **Reject** it. A priority shows on the track only once set, in its colour (P0 red, P1 orange, P2 blue, P3 grey).
- **Projects.** Tracks belong to the repository they were laid out from (worktrees count as one). A
  folder that is no project — a spare folder the app starts a chat in, a scratchpad, anything under the
  temporary folders, Codex's chat folders — never makes one: a chat there still works on its track, and
  one moved to its own folder says so. The pane shows this chat's project — plus tracks in no project —
  with a row to switch to another or **All**; under a track's **⋯**, **⌂ <project>** moves it in one press
  (projects that hold tracks, this chat's own, and no project). **✕ Remove** beside the project shown puts
  each of its tracks in no project. Projects come in the order you set: in Full, **← →** beside the
  project shown move it, the same in every chat (only you set it, never an agent); until you do, this
  chat's project comes first, then the most recently active, with **All** last. Chats working in other projects stay out
  too. The band and the agents' summary stay on the chat's own project and name the others in one line; a
  dependency on another project's step says which project it is in.
- **This chat.** The step this chat holds, first thing in its pane; every pane marks which chat holds which step.
- **Needs you.** Checkpoints, proposed skips and moves, and reviews to confirm, each waiting for
  **Confirm / Reject** — also in a track set aside in the backlog or closed, since such a step can still
  hold up work elsewhere; several proposed moves, or skips, of one track fold into one line that opens to the
  list and **Confirm all**; failed steps; and steps left running with nobody on them (**◌ stale**). A step's own
  **⋯** offers the same: **Confirm move → <target>** or **Confirm skip**, with the reason, and **Reject**.
  **▸ Unblocked today** lists steps that became free to start in the last day — the last step they waited
  on closed, perhaps in another track — so a stage that may begin is not missed.
- **Working now** (Full, folded until opened). Live sessions and subagents and what each one is doing this
  moment. A subagent whose chat has given no sign for a day is not working any more, whatever its last word
  was: it is counted as older and hidden.
- **↻ Roadmap updated.** A chat keeps the plugin code it started with. When the plugin's files on disk
  change (a working copy, or a folder in `CLAUDE_CODE_PLUGIN_DIRS`), the pane and the band say so, with a
  button that copies `/reload-plugins`: run it to load the new code in place, or restart the chat. A marketplace update installs into a new folder, which a running chat does
  not watch.

### Review policy

A plan can say how a step's work must be reviewed before it counts as done — on the step, or for the
whole track:

```json
"review": { "required": true, "independence": "cross-model", "mode": "adversarial" }
```

`independence` is `any`, `other-session` (not the chat that did the work) or `cross-model` (a different
model family: Claude builds, Codex reviews). New steps must say it; `{ "required": false }` opts out on
purpose. Keep it for the steps where a second look pays off — the complicated or risky ones. A worker's
done waits for a qualifying review, and each new done needs a new one — so the worker reports done when
the work is ready for review, before any push. A plan (or an agent's `edit`) can raise a policy but never
lower it. Because no process on one machine can prove which model wrote a review, a cross-model pass comes
to **Needs you** with the reviewer and the evidence, and your **Confirm ✓** closes it.

**Your word on one step's review.** A step's ⋯ → **⚖ Review** sets its policy: another model, a fresh
chat, any, none, and adversarial on or off. Raising it is saved at once. Lowering it — say, no Codex at
hand, so a fresh Claude chat reviews instead — asks why, and the step then shows **⚖↓** with what it was
laid out for, what it is now, your reason and the date, for as long as it stands, closed or not; its track
counts such steps. No plan or agent changes a policy you set. A reviewer says what it did — `mode`
(adversarial or standard), `fresh` (no implementation context), `ran_tests` — and that shows beside its
verdict; nothing checks it, so a review that declares less than its policy asks is pointed out, not
refused. A pass **with findings** shows "fixes not reviewed again" until a new round passes.

**What may block.** A reviewer can always find one more thing. So a `fail` must name at least one finding
that blocks: the step's done criteria are not met, something that worked is broken, it goes wrong in normal
use, or it loses data, money or security, even if rarely. Each finding comes with its scenario, likelihood
and impact; a `fail` with nothing that blocks is refused, and an unlikely finding cannot block as normal
use. What does not block goes to the backlog by itself, once, and the step passes **with findings**. The
reviewer judges the likelihood itself; the scenario is there so you can check it. The rule stands in the
step's brief while it needs a review. A `REVISE` carried over from Codex stays a fail, and Needs you says so when none
of its findings blocks.

**Coordinator notes.** A chat that coordinates a project for days gets summarized again and again and loses
details. Its notes hold what a new chat needs to take over: a short **state now**, replaced as things change,
and a dated **journal**, newest first, that is only added to (a correction is a new entry).

- **You give the role.** In the pane's *Notes* tab, in the chat itself: *Make this chat coordinator*. One chat per project; giving it to
  a new chat takes it from the old one, and *Remove coordinator* takes it away. No tool gives it.
- **Handing over**: open a new chat, press the button, write your next message. The notes go with it. They
  come back by themselves after a compaction. Every other chat of the project is told in one line that they exist.
- **You read them** in the *Notes* tab, beside Done, in Focus and in Full.
- **Limits**: 1000 characters an entry, 1500 for the state; more is refused with how much to cut. The coordinator
  starts with the latest entries (about 6000 characters); older ones are never deleted and are read with `skip`.
- **What goes where**: steps in the roadmap, lasting rules in memory, the current state and the handover here.
- **Not a lock.** "Only the coordinator writes" is a rule of the tool: a chat with access to your disk can still change the
  files. They are plain text, so no passwords, keys or production data.

**No second model at hand.** Without Codex (or another model family) a cross-model step could only wait,
or be lowered one by one. Full's **⚖ 2nd model: on / off** says it once for the whole roadmap — your word
only, never an agent's. While it is off, a step that asks for a cross-model review takes a review from a
fresh chat (not the one that did the work), the pane says so in a line under the header, and each pass
counted that way shows **⚖↓ no 2nd model** (its track counts it) — also after you turn it back on, so it
stays clear which steps passed a weaker check. When Codex is not found here and steps wait for another
model, Needs you offers **No second model here** once (or **Keep it**); nothing is switched for you.

**A Codex review that cannot write.** When Codex reviews in a read-only sandbox — as
[claudex-loop](https://github.com/chaseai-yt/claudex-loop) runs it — it cannot write the roadmap. The host
carries the verdict over after each round:

```bash
node ~/.claude/mods/roadmap/cli/roadmap.mjs review <track>/<id> --from-codex <result.json | session id> [--follow-ups]
```

The verdict is read from Codex's own session log (`~/.codex/sessions`), not from the host's words:
APPROVED is a pass (with findings if any were noted), REVISE a fail, BLOCKED records nothing. It is dated
when Codex finished, so it never counts for work reported done after it, and it is recorded once.
`--follow-ups` files a passed review's findings as follow-ups.

A Codex review run **outside claudex-loop** is carried over by its session id alone:
`review <track>/<id> --codex-session <id> [--codex-home <dir>]`. Its final answer needs one verdict line —
`Verdict: APPROVED` (`REVISE`, `BLOCKED`), or the bare word opening the answer (`**REVISE**`) — the first numbered
list after it its findings; with APPROVED, a numbered line starting with FIXED confirms a fix and is no finding. The
verdict and model are read from the log as above, and the round's note says it ran outside the loop.
`--codex-home` (or `CODEX_HOME`) names Codex's folder when it ran with its own. No log, or no single readable
verdict: refused.

### Tools the model gets

| Tool | Purpose |
|---|---|
| `roadmap plan` | lay out or re-lay one track: phases, steps with `why` / `scope` / `done_when`, checkpoints, `blocked_by` (loops are refused) |
| `roadmap add` | add one step to a track that exists, with its brief, dependencies and review policy; nothing else in the track changes |
| `roadmap edit` | change one step's title or brief (why, scope, done when, what it waits on) without re-laying its track; raise its review policy (only you lower it) |
| `roadmap step` | read one step's brief before working on it |
| `roadmap mark` | report a status with evidence (`skipped` needs a reason; `moved` needs a target step and a reason); evidence or a note alone adds to the step's dated history and changes nothing else; propose a priority or backlog (`<track>/*` for a whole track), or a backlog item's `label` |
| `roadmap notes` | the project coordinator's notes: any chat reads them; the coordinator chat adds an entry or replaces "state now" |
| `roadmap take` | take a step (a backlog item) into a track when the person asks: it becomes a step there, with its history; the old ref still leads to it |
| `roadmap done` | close a step: what shipped, evidence, follow-ups (filed in the backlog) |
| `roadmap review` | record a review of a step's work: pass, findings or fail, with evidence and what the reviewer did (mode, fresh, tests run) |
| `roadmap status` | read this project's open steps (`all` for every project) and who is working on what |

## Other agents: the CLI

Codex, scripts or any agent that can run a command use the same roadmap through `cli/roadmap.mjs`
(Node ≥ 23.6, no dependencies; it runs the plugin's own model, so the rules are the same):

```
node cli/roadmap.mjs status                 # this project's open steps by priority (--all: every project)
node cli/roadmap.mjs step api/2.1           # a step's brief
node cli/roadmap.mjs json                   # the whole board, for analysis
node cli/roadmap.mjs plan api plan.json     # lay out a track from JSON
node cli/roadmap.mjs mark api/2.1 running
node cli/roadmap.mjs done api/2.1 --shipped "…" --evidence "…" --follow-up "title:P2"
node cli/roadmap.mjs review api/2.1 --verdict pass --evidence "…"
node cli/roadmap.mjs mermaid --out docs/roadmap.md   # what waits on what, as a Mermaid diagram
node cli/roadmap.mjs mark api/1 moved --to api/2 --reason "…"
```

[`cli/AGENTS-snippet.md`](cli/AGENTS-snippet.md) is a ready-to-paste block for an agent's `AGENTS.md`.
An agent running in a sandbox needs write access to the journal folder only (for Codex:
`[sandbox_workspace_write] writable_roots = ["<home>/.claude/roadmap"]`).

## Where the data lives

Everything stays on your machine, in `~/.claude/roadmap/`: one small JSON file per event, plus a
heartbeat file per live session. Nothing is sent anywhere. Other tools can take part by following
[the journal format](docs/journal-format.md).

To keep a roadmap with a project instead, set `CLAUDE_ROADMAP_DIR` to a folder inside the repository
(for example `.roadmap/`) and commit its `events/` folder: every event is its own file, so merging two
branches' roadmaps is merging two sets of files, with no conflicts. Keep `live/` out of git; it only says
which sessions are working right now.

## Why an event journal instead of one `roadmap.json`?

The obvious design is one file holding the current roadmap that every agent reads, edits and writes back.
With several sessions working at once, that loses work: two agents read version 12, both write their own
version 13, and the second write silently erases the first. Locks would fix it, but a crashed session
leaves its lock behind.

So nothing here is ever rewritten. Every change — a plan, a status, an added item, a priority — is a new
small file in `events/`, and the roadmap you see is computed from all of them:

- **No lost updates.** Two sessions writing at the same moment write two different files.
- **Order does not matter.** Events are applied by their timestamp, so files that arrive late, out of
  order or twice give the same roadmap. That is what lets a session that was offline for an hour, or a
  second machine syncing the folder, join without conflicts.
- **Rules live in the fold, not in the writers.** "A worker's `done` on a checkpoint waits for the
  person", "the person's priority beats an agent's", "your items survive a re-laid plan" are decided
  when the events are read. An agent cannot get around them by writing a different state.
- **History for free.** Every event says who did what and when, which is what the Days view shows.
- **Easy to version.** Point it at a folder in a repository and merging two branches is merging two
  sets of files.

## Develop

```
claude plugin validate .
claude plugin test .
```

How the modules fit together, where each rule lives and what to watch for when changing them:
[docs/architecture.md](docs/architecture.md).

To run your working copy instead of the installed one, add its folder to `CLAUDE_CODE_PLUGIN_DIRS`.

## Suggestions welcome

This started as a tool for one person juggling many parallel Claude sessions, and it is shaped by real
use. Ideas, rough edges and "it would be great if…" are all welcome: open an
[issue](https://github.com/D4rxio/agent-roadmap/issues) or a pull request. If you change the journal
format, update [docs/journal-format.md](docs/journal-format.md) and add a test in `tests/` — the board is
rebuilt from events in any order, so every new event kind needs a test that proves order and duplicates
do not change the result.

## License

MIT
