import type { RoadmapBoard, RoadmapPriority, RoadmapReview, RoadmapReviewPolicy, RoadmapStatus, RoadmapStep, RoadmapTrack } from '../types'
import { notesText, stamp, blocking, nothingBlocks, backlogItems, byLabel, orderProjects, setAside, movedAway, declaredShort, declaredText, loweredText, policyOf, policyShort, stricter, ICONS, PRIORITIES, attention, groupProposals, chainGraph, chainText, externalNote, mermaidOf, rankFor, trackDone, workingIn, family, byPriority, days, doneSeries, dayOf, duration, progress, progressBar, when } from './model'
import type { ChainGraph, ChainNode, ProposalGroup } from './model'
import type { ShownProposal } from './actions'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Els = Record<string, any>

/** Which tracks the list shows: in progress ('tracks'), to do, backlog or done ('days' and 'chains' are older names kept for a stored choice). */
export type RoadmapView = 'tracks' | 'todo' | 'days' | 'hold' | 'backlog' | 'chains' | 'done' | 'notes'

export type PaneData = {
  /** The board for the project shown (its tracks and those not placed in any); `projects` lists them all. */
  board: RoadmapBoard
  /** The whole board, every project: what the Chains tab draws from (a chain may cross projects). */
  whole?: RoadmapBoard
  /** The track the Chains tab shows, as picked in this chat (else this chat's own). */
  chainTrack?: string
  /** The track this chat last worked in. */
  chatTrack?: string
  /** Whether the Chains tab shows the finished steps it would fold away. */
  chainDone?: boolean
  onChainDone?: (show: boolean) => void
  /**
   * How tightly the pane is drawn to stay within the engine's size limit: 0 everything; 1 and 2 show at
   * most PER_FIT[fit] steps of an open list, the rest summed up in a line; 3 also folds every track but
   * the one this chat holds. Set by `drawPaneFit`, never by hand.
   */
  fit?: number
  /** What the person searches for in the Tracks view, and how a change of it is kept. */
  search?: string
  onSearch?: (query: string) => void
  /** Opens the Chains diagram in a wide pane of its own. */
  onWide?: () => void
  /** This is that wide pane. */
  wide?: boolean
  onChainTrack?: (track: string) => void
  /** The project shown: a key, or '*' for every project. */
  project?: string
  /** This chat's own project. */
  here?: string
  /** Show a project: '' this chat's own, '*' every one, or a key. */
  onProjectView?: (project: string) => void
  /** The person places a track in a project, or in none (null). */
  onPlace?: (track: string, project: string | null) => void
  /** The person removes a project: its tracks go to no project. */
  onRemoveProject?: (project: string) => void
  /** The person sets one step's review policy (raised or lowered), with the reason for a lowering. */
  onReviewPolicy?: (track: string, id: string, policy: RoadmapReviewPolicy, reason: string) => void
  view: RoadmapView
  expanded: string[]
  now: number
  tz: number
  me: string
  cols: number
  canDraw: boolean
  onView: (view: RoadmapView) => void
  onToggle: (track: string) => void
  /** Phases opened or closed by hand in this chat, `<track>::<phase>` → open; `…::closed`, its closed steps. */
  phaseOpen: Record<string, boolean>
  onTogglePhase: (key: string, open: boolean) => void
  onCopyTrack: (track: string, surface: string) => void
  onCopyAll: (surface: string) => void
  /** Copies one line of text (a title, a step reference) to the clipboard. */
  onCopyText: (text: string, surface: string) => void
  onDecide: (track: string, id: string, status: RoadmapStatus) => void
  /** `<track>/<id>` being renamed, or ''. */
  editing: string
  onCycle: (track: string, id: string, status: RoadmapStatus) => void
  onAdd: (track: string, title: string) => void
  onStartEdit: (ref: string) => void
  onRename: (track: string, id: string, title: string) => void
  onRemove: (track: string, id: string) => void
  onPriority: (track: string, id: string, priority: RoadmapPriority | null) => void
  onBacklog: (track: string, id: string, backlog: boolean) => void
  onTrackPriority: (track: string, priority: RoadmapPriority | null) => void
  onTrackBacklog: (track: string, backlog: boolean) => void
  /** The person puts a whole track on hold until a condition (one sentence), or resumes it (null). */
  onTrackHold?: (track: string, hold: string | null) => void
  /** The person archives a track (hidden, restorable from the Backlog tab) or brings it back. */
  /** Puts a track away (true) or brings it back; `done` says whether it is closed as done. */
  onArchive: (track: string, archived: boolean, done?: boolean) => void
  /** The person closes a track as done, whatever its steps say. */
  onTrackDone?: (track: string) => void
  /** The person moves a track in the list: its new rank (lowest first). */
  onTrackRank?: (track: string, rank: number) => void
  /** The item this chat holds, `<track>/<id>`, or ''. */
  focus: string
  onPin: (ref: string) => void
  /** The person skips a step, with the reason they gave. */
  onSkip: (track: string, id: string, reason: string) => void
  /** The person confirms a proposed move: the step's obligation goes to `to`, for `reason`. */
  onMove: (track: string, id: string, to: string, reason: string) => void
  /** The person confirms a track's proposed moves, or skips, together: exactly the ones shown. */
  onConfirmAll: (track: string, kind: 'moved' | 'skipped', shown: ShownProposal[]) => void
  /** Whether this engine draws styled content inside a Button (2.1.295 on). */
  richButtons: boolean
  /** The plugin's code changed on disk since this chat loaded it. */
  outdated?: boolean
  /** Why the session's state could not be written, if it could not: the pane may lag behind the journal. */
  stateError?: string
  /** Focus shows what matters now; Full every view and control. */
  mode?: 'focus' | 'full'
  onMode?: (mode: 'focus' | 'full') => void
  /** How Full orders the tracks: where the person put them, or by priority. Focus orders by priority. */
  sort?: 'manual' | 'priority'
  onSort?: (sort: 'manual' | 'priority') => void
  /** What Full draws: the list, Days or Chains. */
  shape?: 'list' | 'days' | 'chains'
  onShape?: (shape: 'list' | 'days' | 'chains') => void
  /** Whether Working now is open (Full). */
  liveOpen?: boolean
  onLiveOpen?: (open: boolean) => void
  /** The person makes this chat a project's coordinator (true), or takes the role away. */
  onCoordinator?: (project: string, on: boolean) => void
  /** Backlog groups opened by hand, track → open. */
  blOpen?: Record<string, boolean>
  onBlOpen?: (track: string, open: boolean) => void
  onBlAll?: (open: Record<string, boolean>) => void
  /** The label the Backlog tab is narrowed to ('' : every label), and how a pick is kept. */
  blLabel?: string
  onBlLabel?: (label: string) => void
  /** The person takes a step (a backlog item) into a track: it becomes a step there, nothing to confirm. */
  onTake?: (track: string, id: string, to: string) => void
  /** The person files a backlog item under a label (null: its track's name again). */
  onLabel?: (track: string, id: string, label: string | null) => void
  /** Whether Codex was found here (undefined until the look has finished). */
  codexInstalled?: boolean
  /** The person put away the hint that no second model was found. */
  hintDismissed?: boolean
  onDismissHint?: () => void
  /** The person says whether a second model is at hand. */
  onSecondModel?: (on: boolean) => void
  /** The person sets the order of projects, by key. */
  onProjectOrder?: (order: string[]) => void
  /** The person accepts an agent's order of tracks (the list) or rejects it (empty). */
  onOrder?: (order: string[]) => void
}

/** The tab the list shows: Days and Chains, once tabs, are now a shape of Full. */
export function stateOf(d: Pick<PaneData, 'view'>): 'tracks' | 'todo' | 'hold' | 'backlog' | 'done' | 'notes' {
  return d.view === 'notes' || d.view === 'todo' || d.view === 'hold' || d.view === 'backlog' || d.view === 'done' ? d.view : 'tracks'
}

/** What the pane draws below the header: Focus always the list. */
export function shapeOf(d: Pick<PaneData, 'mode' | 'shape' | 'view'>): 'list' | 'days' | 'chains' {
  if (d.mode !== 'full') return 'list'
  if (d.view === 'days' || d.view === 'chains') return d.view
  return d.shape ?? 'list'
}

/** A track some work has started in: a step running, done, waiting for the person, or failed. */
export function started(t: RoadmapTrack): boolean {
  return t.steps.some(s => !s.backlog && (s.status === 'running' || s.status === 'done' || s.status === 'awaiting' || s.status === 'failed'))
}

/**
 * The open tracks of a state, in the order shown: where the person put them (Full, Manual), else by the
 * most urgent open step, then by how many steps are open.
 */
export function openTracks(d: Pick<PaneData, 'board' | 'mode' | 'sort'>, state: 'tracks' | 'todo'): RoadmapTrack[] {
  const list = d.board.tracks.filter(t => !setAside(t) && (state === 'tracks' ? started(t) : !started(t)))
  if (d.mode === 'full' && d.sort !== 'priority') return list
  const OPENS: RoadmapStatus[] = ['todo', 'running', 'blocked', 'awaiting', 'failed']
  const open = (t: RoadmapTrack) => t.steps.filter(s => !s.backlog && OPENS.includes(s.status))
  const urgency = (t: RoadmapTrack) => Math.min(PRIORITIES.length, ...open(t).map(s => (s.priority ? PRIORITIES.indexOf(s.priority) : PRIORITIES.length)))
  return list
    .map((t, i) => ({ t, i, u: urgency(t), n: open(t).length }))
    .sort((a, b) => a.u - b.u || b.n - a.n || a.i - b.i)
    .map(x => x.t)
}

type Part = { text: string; color?: string; dim?: boolean; bold?: boolean; strike?: boolean; main?: boolean }

/**
 * One line that never wraps. A Text holding styled Texts inside is wrapped by graphical surfaces even
 * with a truncating wrap, and a wrapped row breaks the pane's scrolling (it counts one row per line).
 * So each styled piece is its own Text: fixed parts keep their width, the main part is cut with "…".
 */
function Line(els: Els, key: string, parts: Part[]) {
  const { Box, Text } = els
  return (
    <Box key={key} flexDirection="row" flexGrow={1} flexShrink={1} minWidth={0} overflow="hidden">
      {parts.map((p, i) =>
        p.main ? (
          <Box key={`${key}-main`} flexGrow={1} flexShrink={1} minWidth={0} overflow="hidden">
            <Text wrap="truncate-end" color={p.color} dimColor={p.dim} bold={p.bold} strikethrough={p.strike}>
              {p.text}
            </Text>
          </Box>
        ) : (
          <Box key={`${key}-${i}`} flexShrink={0}>
            <Text color={p.color} dimColor={p.dim} bold={p.bold}>
              {p.text}
            </Text>
          </Box>
        ),
      )}
    </Box>
  )
}

/** " · round 2, before: fail": which review round this is, when there was more than one. */
function roundOf(st: RoadmapStep, r: RoadmapReview | undefined): string {
  const all = st.reviewRounds ?? []
  const i = r ? all.findIndex(x => x.at === r.at && x.actor === r.actor && x.verdict === r.verdict) : -1
  if (i < 1) return ''
  return ` · round ${i + 1}, before: ${all.slice(0, i).map(x => x.verdict).join(', ')}`
}

function shortTitle(text: string, max = 22): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** "This chat: ◐ api/2.4 One error format": the item this chat holds, first thing in its pane. */
function thisChat(els: Els, d: PaneData) {
  const { Box, Text } = els
  if (!d.focus) return null
  const [track, id] = [d.focus.split('/')[0] ?? '', d.focus.split('/').slice(1).join('/')]
  const t = d.board.tracks.find(x => x.name === track)
  const s = t?.steps.find(x => x.id === id)
  // One line, never wrapped: the label is part of it, and only the title is cut.
  return (
    <Box key="this-chat" flexDirection="row" gap={1} marginBottom={1}>
      {Line(els, 'this-chat-line', [
        { text: 'This chat  ', color: 'warning', bold: true },
        ...(s ? [{ text: `${ICONS[s.status]} `, color: COLOR[s.status] }] : []),
        { text: s ? `${d.focus}  ${s.title}` : t ? t.title : d.focus, main: true },
      ])}
      {Btn(els, d, { key: "unpin", plain: true, onPress: () => d.onPin('') }, "Unpin", <Text><Text dimColor>Unpin</Text></Text>)}
    </Box>
  )
}

/** How many journal entries the open notes show; a tight pane shows fewer. */
const NOTES_SHOWN = 10

/**
 * The Notes tab: the project's coordinator notes to read, and who keeps them. A chat of the project can be
 * made its coordinator here.
 */
function notesView(els: Els, d: PaneData) {
  const { Box, Text } = els
  const project = d.project
  if (!project || project === '*') return <Text key="notes-none" dimColor>Pick one project above to see its coordinator notes.</Text>
  const n = d.board.notes?.[project]
  const mine = n?.holder?.session === d.me
  const entries = n?.entries ?? []
  const written = !!n?.state || entries.length > 0
  const last = Math.max(n?.state?.at ?? 0, entries[0]?.at ?? 0)
  const about = [n?.holder ? (mine ? 'this chat' : n.holder.title) : 'no coordinator', last ? when(last, d.now, d.tz) : 'empty'].join(' · ')
  const shown = entries.slice(0, d.fit ? 3 : NOTES_SHOWN)
  const older = entries.length - shown.length
  const body = (key: string, text: string) =>
    text.split('\n').map((l, i) => (
      <Text key={`${key}-${i}`} wrap="wrap">
        {l || ' '}
      </Text>
    ))
  return (
    <Box key="notes" flexDirection="column" gap={1}>
      <Box key="notes-head" flexDirection="row" gap={1}>
        <Text bold>Coordinator notes</Text>
        {Line(els, 'notes-about', [{ text: about, main: true, dim: true }])}
        {d.onCoordinator && project === d.here && !mine
          ? Btn(els, d, { key: 'coord-take', plain: true, onPress: () => d.onCoordinator?.(project, true) }, 'Make this chat coordinator', <Text><Text color="suggestion">Make this chat coordinator</Text></Text>)
          : null}
      </Box>
      {n?.state ? (
        <Box key="notes-state" flexDirection="column">
          <Text bold>{`State now · ${stamp(n.state.at, d.tz)}`}</Text>
          {body('state', n.state.text)}
        </Box>
      ) : null}
      {shown.map((e, i) => (
        <Box key={`note-${entries.length - i}`} flexDirection="column">
          <Text dimColor>{stamp(e.at, d.tz)}</Text>
          {body(`note-${entries.length - i}`, e.text)}
        </Box>
      ))}
      {!written ? (
        <Text key="notes-empty" dimColor wrap="wrap">
          {n?.holder ? 'Nothing written yet.' : 'The chat you make coordinator keeps here how the project stands, so a new chat can take over from it.'}
        </Text>
      ) : null}
      {older > 0 ? <Text key="notes-older" dimColor>{`… ${older} older — Copy all has every entry`}</Text> : null}
      <Box key="notes-actions" flexDirection="row" gap={2}>
        {written ? Btn(els, d, { key: 'notes-copy', plain: true, onPress: (press: any) => d.onCopyText(notesText(n!, { tz: d.tz }), press?.surface ?? 'desktop') }, '⧉ Copy all', <Text><Text dimColor>⧉ Copy all</Text></Text>) : null}
        {n?.holder && d.onCoordinator ? Btn(els, d, { key: 'coord-drop', plain: true, onPress: () => d.onCoordinator?.(project, false) }, 'Remove coordinator', <Text><Text dimColor>Remove coordinator</Text></Text>) : null}
      </Box>
    </Box>
  )
}

/**
 * What a person should know before confirming a reviewed step: a policy they lowered, a review that by its
 * own word falls short of the mode asked, and findings whose fixes nobody reviewed again.
 */
function reviewNotes(els: Els, st: RoadmapStep) {
  const { Text } = els
  const r = st.passedReview
  const failed = st.reviewState === 'failed' ? [...st.reviews].reverse().find(x => x.verdict === 'fail') : undefined
  const holds = (failed?.findings ?? []).filter(blocking)
  const notes = [
    failed && nothingBlocks(failed) ? '⚠ failed, yet none of its findings blocks: yours to decide' : '',
    holds.length ? `blocks: ${holds.map(f => `${f.title}${f.likelihood ? ` (likelihood ${f.likelihood})` : ''}`).join('; ')}` : '',
    st.lowered ? `review lowered by you: ${loweredText(st)}` : '',
    r && declaredShort(st.review, r) ? `⚠ ${declaredShort(st.review, r)}` : '',
    st.findingsOpen ? `findings${r?.followUps ? `: ${r.followUps} follow-up${r.followUps === 1 ? '' : 's'}` : ''} — fixes not reviewed again` : '',
  ].filter(Boolean)
  if (!notes.length) return null
  return (
    <Text key={`rnotes-${st.track}-${st.id}`} color="warning" wrap="truncate-end">
      {`   ${notes.join(' · ')}`}
    </Text>
  )
}

/**
 * Whose review a step waits for, in words a person reads at a glance: the other model's by name where
 * the pair is known (Claude's work → Codex's review, and the other way round), else in general terms.
 * Your own confirmation is not a review here — it always comes last.
 */
export function whoseReview(s: { review?: { independence?: string }; implementer?: { actor: string } }, noSecond = false): string {
  if (s.review?.independence === 'cross-model' && noSecond) return 'a fresh chat\'s review (no second model)'
  if (s.review?.independence === 'cross-model') {
    const done = family(s.implementer?.actor)
    return done === 'claude' ? "Codex's review" : done === 'codex' ? "Claude's review" : "another model's review"
  }
  return s.review?.independence === 'other-session' ? 'a review from another chat' : 'a review'
}

/** A click on the priority chip raises it: none → P3 → P2 → P1 → P0 → none. */
export function nextPriority(p: RoadmapPriority | undefined): RoadmapPriority | null {
  if (!p) return 'P3'
  const i = PRIORITIES.indexOf(p)
  return i === 0 ? null : (PRIORITIES[i - 1] ?? null)
}

const PRIO_COLOR: Record<RoadmapPriority, string> = { P0: 'error', P1: 'warning', P2: 'suggestion', P3: 'subtle' }

function prioChip(els: Els, d: PaneData, t: RoadmapTrack, s: RoadmapStep) {
  const { Text } = els
  return (
    // Pressed in turn (P3 → P2 → P1 → P0 → none), so it keeps the step's action row open.
    Btn(els, d, { key: `prio-${t.name}/${s.id}`, plain: true, onPress: () => d.onPriority(t.name, s.id, nextPriority(s.priority)) }, `Priority ${s.priority ?? '·'}`, <Text>{'Priority '}{s.priority ? <Text bold color={PRIO_COLOR[s.priority]}>{s.priority}</Text> : <Text dimColor>·</Text>}</Text>)
  )
}

/**
 * A Button with styled content where the engine draws it (2.1.295 on), and the same Button with its
 * plain label on older engines, which take one string child only: the pane works on both.
 */
function Btn(els: Els, d: { richButtons: boolean }, props: Record<string, any>, label: string, rich: any) {
  const { Button } = els
  return d.richButtons ? (
    <Button {...props} label={label}>
      {rich}
    </Button>
  ) : (
    <Button {...props}>{label}</Button>
  )
}

/** What a click on a step's icon makes of it: the person's own word, so it also closes a checkpoint. */
export function nextStatus(status: RoadmapStatus): RoadmapStatus {
  if (status === 'todo' || status === 'blocked' || status === 'failed') return 'running'
  if (status === 'running' || status === 'awaiting') return 'done'
  // done, skipped and moved all go back to todo: a skip or a move is undone by the same click.
  return 'todo'
}

const COLOR: Record<RoadmapStatus, string> = {
  todo: 'subtle',
  running: 'warning',
  done: 'success',
  failed: 'error',
  blocked: 'subtle',
  awaiting: 'permission',
  skipped: 'subtle',
  moved: 'subtle',
}

// Mid-tone fills that read on both a light and a dark page.
const FILL: Record<RoadmapStatus, string> = {
  done: '#3fb950',
  awaiting: '#58a6ff',
  running: '#d29922',
  blocked: 'url(#blocked)',
  failed: '#e5534b',
  todo: 'rgba(128,128,128,0.22)',
  skipped: 'rgba(128,128,128,0.22)',
  moved: 'rgba(128,128,128,0.22)',
}

const ORDER: RoadmapStatus[] = ['done', 'awaiting', 'running', 'blocked', 'failed', 'todo']

/** One stacked bar: done, awaiting, running, blocked, failed, then what is left. */
export function progressSvg(steps: RoadmapStep[]): string {
  const total = Math.max(1, steps.length)
  let x = 0
  const rects = ORDER.map(status => {
    const n = steps.filter(s => s.status === status).length
    if (n === 0) return ''
    const w = (n / total) * 1000
    const r = `<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="6" fill="${FILL[status]}"/>`
    x += w
    return r
  }).join('')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="6" viewBox="0 0 1000 6" preserveAspectRatio="none">` +
    `<clipPath id="r"><rect width="1000" height="6" rx="3" ry="3"/></clipPath>` +
    // Blocked is waiting, not broken: muted diagonal stripes, red stays for failed.
    `<pattern id="blocked" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<rect width="6" height="6" fill="rgba(128,128,128,0.30)"/><rect width="3" height="6" fill="rgba(128,128,128,0.55)"/></pattern>` +
    `<g clip-path="url(#r)">` +
    `<rect width="1000" height="6" fill="${FILL.todo}"/>${rects}</g></svg>`
  )
}

/** Steps finished per day, oldest first; today's bar is the brightest. */
const NODE_FILL: Record<RoadmapStatus, [string, string]> = {
  done: ['#d8f3dc', '#3fb950'],
  running: ['#fff1c2', '#d29922'],
  awaiting: ['#dbeafe', '#58a6ff'],
  blocked: ['#eceff1', '#8b949e'],
  failed: ['#fde2e1', '#e5534b'],
  todo: ['#ffffff', '#8b949e'],
  skipped: ['#f6f8fa', '#d0d7de'],
  moved: ['#f6f8fa', '#d0d7de'],
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * One track's chains drawn top to bottom, to fit a tall, narrow pane: a row per step of the chain, the
 * steps that can go side by side side by side, each box in its status colours (its own fill, so it reads
 * on a light and a dark page), the next step outlined, the longest open chain in bold arrows, a moved
 * step's arrow dashed, steps of other tracks dashed and faded.
 */
export function chainSvg(g: ChainGraph, opts: { maxAcross?: number; focus?: string } = {}): { svg: string; width: number; height: number } {
  // At most `maxAcross` boxes side by side (what the pane's width holds); a step of the chain with more
  // goes on over further rows instead of making the picture too wide to read.
  const across = Math.max(1, Math.min(g.rows, opts.maxAcross ?? 2))
  const [W, H, GX, GY, PAD] = [across === 1 ? 320 : across === 2 ? 230 : 180, 42, 14, 26, 8]
  const width = PAD * 2 + across * W + (across - 1) * GX
  const perLayer = new Map<number, ChainNode[]>()
  for (const n of g.nodes) perLayer.set(n.layer, [...(perLayer.get(n.layer) ?? []), n])
  const at = new Map<string, { x: number; y: number }>()
  let y = PAD
  for (let l = 0; l < g.layers; l++) {
    const row = (perLayer.get(l) ?? []).sort((a, b) => a.row - b.row)
    for (let i = 0; i < row.length; i += across) {
      const line = row.slice(i, i + across)
      // Each line centred, so a single step sits in the middle of the ones around it.
      const left = PAD + ((across - line.length) * (W + GX)) / 2
      line.forEach((n, k) => at.set(n.ref, { x: left + k * (W + GX), y }))
      y += H + GY
    }
  }
  const height = Math.max(PAD * 2 + H, y - GY + PAD)
  const cut = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)
  const fits = Math.floor((W - 16) / 6.6)
  const arrows = g.edges.map(e => {
    const a = at.get(e.from)!
    const b = at.get(e.to)!
    const [x1, y1, x2, y2] = [a.x + W / 2, a.y + H, b.x + W / 2, b.y]
    const mid = (y1 + y2) / 2
    return (
      `<path d="M${x1},${y1} C${x1},${mid} ${x2},${mid} ${x2},${y2 - 6}" fill="none" stroke="${e.critical ? '#d29922' : '#8b949e'}" ` +
      `stroke-width="${e.critical ? 2.5 : 1.3}"${e.moved ? ' stroke-dasharray="4 3"' : ''} marker-end="url(#arrow)"/>`
    )
  })
  const boxes = g.nodes.map(n => {
    const { x, y } = at.get(n.ref)!
    const [fill, stroke] = NODE_FILL[n.status]
    const faded = n.status === 'skipped' || n.status === 'moved' || n.foreign ? ' opacity="0.7"' : ''
    const here = n.ref === opts.focus
    const head = `${here ? '● this chat  ' : ''}${ICONS[n.status]} ${n.ref}${n.external ? ` · ${n.external}` : ''}${n.next ? '  ▸ next' : ''}${n.critical ? '  ★' : ''}`
    // Where this chat is: a halo around its step, so it stands out in a long chain.
    const halo = here ? `<rect x="${x - 4}" y="${y - 4}" width="${W + 8}" height="${H + 8}" rx="${(n.checkpoint ? 12 : 6) + 4}" fill="none" stroke="#f0883e" stroke-width="3"/>` : ''
    // The whole title (the box cuts it) and the status, shown on hover.
    const tip = `<title>${esc(`${n.ref} — ${n.title} (${n.status}${n.checkpoint ? ', checkpoint' : ''}${n.external ? `, project ${n.external}` : ''})`)}</title>`
    return (
      `<g${faded}>${tip}${halo}<rect x="${x}" y="${y}" width="${W}" height="${H}" rx="${n.checkpoint ? 12 : 6}" fill="${fill}" ` +
      `stroke="${n.next ? '#58a6ff' : stroke}" stroke-width="${n.next ? 3 : 1.2}"${n.foreign ? ' stroke-dasharray="3 2"' : ''}/>` +
      `<text x="${x + 8}" y="${y + 15}" font-size="10" fill="#57606a">${esc(cut(head, fits + 6))}</text>` +
      `<text x="${x + 8}" y="${y + 32}" font-size="12" fill="#1f2328">${esc(cut(n.title, fits))}</text></g>`
    )
  })
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" ` +
    `font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">` +
    `<defs><marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">` +
    `<path d="M0,0 L8,4 L0,8 z" fill="#8b949e"/></marker></defs>${arrows.join('')}${boxes.join('')}</svg>`
  return { svg, width, height }
}

/** The most the drawing element takes (`SvgProps.source`). */
export const SVG_MAX = 131072

/** The tracks with a chain in the project shown — the Chains tab offers them one at a time. */
export function chainTracks(d: Pick<PaneData, 'board' | 'whole' | 'project'>): string[] {
  const g = chainGraph(d.whole ?? d.board, d.project)
  const shown = new Set(d.board.tracks.map(t => t.name))
  return [...new Set(g.nodes.map(n => n.track))].filter(t => shown.has(t)).sort()
}

function chainsView(els: Els, d: PaneData) {
  const { Box, Text, Button, Svg } = els
  const tracks = chainTracks(d)
  // This chat's track first: the one it holds a step in, else the one it last worked in.
  const track = [d.chainTrack, d.focus?.split('/')[0], d.chatTrack].find(t => t && tracks.includes(t)) ?? tracks[0]
  const g = track ? chainGraph(d.whole ?? d.board, d.project, { track, done: d.chainDone, focus: d.focus }) : chainGraph(d.board, d.project)
  const folded = track ? (chainGraph(d.whole ?? d.board, d.project, { track, focus: d.focus }).hidden ?? 0) : 0
  const mermaid = mermaidOf(g)
  const title = (name: string) => d.board.tracks.find(t => t.name === name)?.title ?? name
  return (
    <Box key="chains" flexDirection="column">
      {/* Which track: the one shown stands out, the others step back. */}
      {tracks.length > 1 ? (
        <Box key="chain-tracks" flexDirection="row" gap={2} flexWrap="wrap" marginBottom={1}>
          {tracks.map((name, i) =>
            Btn(
              els,
              d,
              { key: `chain-track-${i}`, plain: true, onPress: () => d.onChainTrack?.(name) },
              name === track ? `[${name}]` : name,
              name === track ? <Text><Text bold>{name}</Text></Text> : <Text><Text dimColor>{name}</Text></Text>,
            ),
          )}
        </Box>
      ) : null}
      {/* The track's title is what this view is about; its actions are secondary. */}
      <Box flexDirection="row" gap={2}>
        <Text bold wrap="truncate-end">
          {track ? title(track) : 'Chains'}
        </Text>
        <Box flexGrow={1} />
        {d.onWide && !d.wide && d.canDraw
          ? Btn(els, d, { key: 'chain-wide', plain: true, onPress: () => d.onWide?.() }, '⤢ Wide', <Text><Text dimColor>⤢ Wide</Text></Text>)
          : null}
        {Btn(
          els,
          d,
          { key: 'copy-mermaid', plain: true, onPress: (press: any) => d.onCopyText(mermaid, press?.surface ?? 'desktop') },
          '⧉ Copy as Mermaid',
          <Text><Text dimColor>⧉ Copy as Mermaid</Text></Text>,
        )}
      </Box>
      {(() => {
        // Where this chat stands, in words: in a long chain the box alone is easy to miss.
        const here = d.focus ? g.nodes.find(n => n.ref === d.focus) : undefined
        if (!here) return null
        return Line(els, 'chain-here', [
          { text: '● this chat  ', color: 'warning', bold: true },
          { text: `${here.ref} ${here.title}`, main: true },
          { text: `  — level ${here.layer + 1} of ${g.layers}`, dim: true },
        ])
      })()}
      {/* The key, quietly, with the one toggle it needs. */}
      <Box flexDirection="row" gap={2} marginBottom={1}>
        <Text dimColor wrap="truncate-end">
          {`▸ next · ★ longest · dashed: moved, other track${!d.chainDone && g.hidden ? ` · ${g.hidden} done hidden` : ''}`}
        </Text>
        <Box flexGrow={1} />
        {folded
          ? Btn(
              els,
              d,
              { key: 'chain-done', plain: true, onPress: () => d.onChainDone?.(!d.chainDone) },
              d.chainDone ? 'Hide done' : 'Show done',
              <Text><Text dimColor>{d.chainDone ? 'Hide done' : 'Show done'}</Text></Text>,
            )
          : null}
      </Box>
      {g.nodes.length === 0 && folded ? (
        // Everything in this track's chains is finished: say so, rather than that nothing waits on anything.
        <Text dimColor>{`Nothing open in this track's chains: ${folded} finished step${folded === 1 ? ' is' : 's are'} folded. Show done draws them.`}</Text>
      ) : g.nodes.length === 0 ? (
        <Text dimColor>No step waits on another yet. Plans give steps blocked_by; moves show here too.</Text>
      ) : d.canDraw && Svg ? (
        (() => {
          // As many boxes side by side as the pane's width holds (about 8 px a column), never fewer than one.
          const px = Math.max(20, d.cols) * 8
          const drawn = chainSvg(g, { maxAcross: Math.max(1, Math.floor((px + 14) / 244)), focus: d.focus })
          // The drawing element takes at most 131072 characters: a chain that large reads as text instead.
          if (drawn.svg.length > SVG_MAX) {
            return (
              <Box key="chain-as-text" flexDirection="column">
                <Text dimColor wrap="truncate-end">Too large to draw here — as text (⧉ Copy as Mermaid draws it elsewhere):</Text>
                {chainText(g, d.focus).map((line, i) => (
                  <Text key={`chain-${i}`} wrap="truncate-end">
                    {line}
                  </Text>
                ))}
              </Box>
            )
          }
          const fit = Math.min(1, px / drawn.width)
          // Interactive (a script-less frame): hovering a box shows its whole title.
          return <Svg key="chain-graph" source={drawn.svg} alt={`the chains of ${track ?? 'the roadmap'}`} height={Math.max(40, Math.round(drawn.height * fit))} isInteractive />
        })()
      ) : (
        chainText(g, d.focus).map((line, i) => (
          <Text key={`chain-${i}`} wrap="truncate-end">
            {line}
          </Text>
        ))
      )}
    </Box>
  )
}

/** The wide Chains pane: the diagram alone, with its track picker, as wide as the dock opens. */
export function drawChainsPane(els: Els, d: PaneData) {
  const { Box, Text } = els
  return (
    <Box flexDirection="column">
      <Text dimColor wrap="truncate-end">Esc closes this pane.</Text>
      {chainsView(els, d)}
    </Box>
  )
}

export function sparkSvg(series: number[]): string {
  const max = Math.max(1, ...series)
  const w = 1000 / series.length
  const bars = series
    .map((n, i) => {
      const h = n === 0 ? 2 : 4 + (n / max) * 32
      const last = i === series.length - 1
      const fill = n === 0 ? 'rgba(128,128,128,0.25)' : last ? '#3fb950' : 'rgba(63,185,80,0.6)'
      return `<rect x="${(i * w + w * 0.15).toFixed(1)}" y="${(36 - h).toFixed(1)}" width="${(w * 0.7).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${fill}"><title>${n} done</title></rect>`
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="36" viewBox="0 0 1000 36" preserveAspectRatio="none">${bars}</svg>`
}

const BLOCKS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█']
function sparkText(series: number[]): string {
  const max = Math.max(1, ...series)
  return series.map(n => (n === 0 ? '·' : BLOCKS[Math.min(7, Math.round((n / max) * 7))])).join('')
}

function stepRight(s: RoadmapStep, d: PaneData): string {
  if (s.status === 'blocked') return `waits on ${s.blockedBy.map(r => `${r}${externalNote(d.board, r, s.track)}`).join(', ')}`
  if (s.status === 'done') return s.endedAt ? when(s.endedAt, d.now, d.tz) : ''
  if (s.status === 'running' && s.stale) return `stale · nobody on it since ${s.lastAt ? when(s.lastAt, d.now, d.tz) : 'long ago'}`
  if (s.status === 'running') return s.startedAt ? `for ${duration(d.now - s.startedAt)}` : 'running'
  if (s.status === 'awaiting' && s.reviewPending) return s.reviewState === 'failed' ? 'review failed' : 'review owed'
  if (s.status === 'awaiting' && s.reviewState === 'reviewed') return 'reviewed · to confirm'
  if (s.status === 'awaiting') return s.proposed === 'skipped' ? 'skip to confirm' : s.proposed === 'moved' ? `move to ${s.movedTo ?? '?'} to confirm` : 'to confirm'
  if (s.status === 'skipped') return `skipped: ${s.skipReason ?? 'no reason'}`
  if (s.status === 'moved') return s.movedFinal ? `moved to ${s.movedFinal}` : `moved to ${s.movedTo ?? '?'} (chain broken)`
  if (s.status === 'failed') return s.endedAt ? `failed ${when(s.endedAt, d.now, d.tz)}` : 'failed'
  if (s.carries?.length) return `also answers for ${s.carries.join(', ')}`
  return ''
}

/** "today +2 · yesterday +3 · last 14:02": a track's recent momentum in one line. */
function momentum(t: RoadmapTrack, d: PaneData): string {
  const today = dayOf(d.now, d.tz)
  let td = 0
  let yd = 0
  for (const s of t.steps) {
    if (s.status !== 'done' || s.endedAt === undefined) continue
    const day = dayOf(s.endedAt, d.tz)
    if (day === today) td++
    else if (day === today - 1) yd++
  }
  const parts = [td ? `today +${td}` : '', yd ? `yesterday +${yd}` : '']
  const last = Math.max(0, ...t.steps.map(s => s.lastAt ?? 0))
  if (last) parts.push(`moved ${when(last, d.now, d.tz)}`)
  return parts.filter(Boolean).join(' · ')
}

function Row(els: Els, key: string, left: any, right?: string, rightColor?: string) {
  const { Box, Text } = els
  return (
    <Box key={key} flexDirection="row" gap={1}>
      <Box flexGrow={1} flexShrink={1} minWidth={0}>
        {left}
      </Box>
      {right ? (
        <Box flexShrink={2} minWidth={0} overflow="hidden">
          <Text dimColor={!rightColor} color={rightColor} wrap="truncate-end">
            {right}
          </Text>
        </Box>
      ) : null}
    </Box>
  )
}

function Bar(els: Els, d: PaneData, key: string, steps: RoadmapStep[]) {
  const { Text, Svg } = els
  if (d.canDraw && Svg) return <Svg key={key} source={progressSvg(steps)} alt="progress" height={6} />
  const done = steps.filter(s => s.status === 'done').length
  return (
    <Text key={key} color="success">
      {progressBar(done, steps.length, Math.max(8, Math.min(40, d.cols - 4)))}
    </Text>
  )
}

function header(els: Els, d: PaneData) {
  const { Box, Text, Button } = els
  const tab = (view: RoadmapView, label: string) => (
    <Button key={`view-${view}`} plain variant={stateOf(d) === view ? 'primary' : undefined} onPress={() => d.onView(view)}>
      {stateOf(d) === view ? `[${label}]` : ` ${label} `}
    </Button>
  )
  // With more than one project, a row to pick which one the pane shows; this chat's own is the default.
  // Every project with tracks (archived ones count: Backlog shows them), and this chat's own. Shown when
  // there is a choice, or when the pane is away from this chat's project, so there is always a way back.
  const projects = orderProjects(
    (d.board.projects ?? []).filter(p => p.tracks > 0 || p.archived > 0 || p.key === d.here),
    d.board.projectOrder,
    d.here,
  )
  // In Full, the project shown moves one place left or right: the person's order, the same in every chat.
  const at = projects.findIndex(p => p.key === d.project)
  const move = (by: number) => {
    const keys = projects.map(p => p.key)
    const [k] = keys.splice(at, 1)
    keys.splice(at + by, 0, k!)
    d.onProjectOrder?.(keys)
  }
  const arrows =
    d.mode === 'full' && d.onProjectOrder && at >= 0 && projects.length > 1
      ? [
          at > 0 ? Btn(els, d, { key: 'proj-left', plain: true, onPress: () => move(-1) }, '←', <Text><Text dimColor>←</Text></Text>) : null,
          at < projects.length - 1 ? Btn(els, d, { key: 'proj-right', plain: true, onPress: () => move(1) }, '→', <Text><Text dimColor>→</Text></Text>) : null,
        ]
      : []
  const removable = d.onRemoveProject ? projects.find(p => p.key === d.project && p.key !== d.here) : undefined
  const picker =
    d.onProjectView && (projects.length > 1 || (d.project !== undefined && d.project !== (d.here ?? '*'))) ? (
      <Box key="projects" flexDirection="row" gap={1} marginBottom={1}>
        {/* The project shown stands out, the others step back. */}
        {[...projects.map(p => ({ key: p.key, name: p.name, to: p.key === d.here ? '' : p.key })), { key: '*', name: 'All', to: '*' }].map((p, i, all) =>
          Btn(
            els,
            d,
            { key: i === all.length - 1 ? 'proj-all' : `proj-${i}`, plain: true, onPress: () => d.onProjectView?.(p.to) },
            d.project === p.key ? `[${p.name}]` : ` ${p.name} `,
            d.project === p.key ? <Text><Text bold>{`[${p.name}]`}</Text></Text> : <Text><Text dimColor>{` ${p.name} `}</Text></Text>,
          ),
        )}
        {arrows}
        {removable ? Btn(els, d, { key: 'proj-remove', plain: true, onPress: () => d.onStartEdit(`rmproj:${removable.key}`) }, '✕ Remove', <Text dimColor>✕ Remove</Text>) : null}
      </Box>
    ) : null
  // Removing the project shown (never this chat's own) asks once: its tracks lose their place.
  const asking = removable && d.editing === `rmproj:${removable.key}` ? removable : undefined
  const confirm = asking ? (
    <Box key="proj-confirm" flexDirection="row" flexWrap="wrap" columnGap={2} marginBottom={1}>
      <Text>{`Remove ${asking.name}? Its ${asking.tracks + asking.archived} tracks go to no project.`}</Text>
      {Btn(els, d, { key: 'proj-remove-yes', plain: true, onPress: () => { d.onRemoveProject?.(asking.key); d.onStartEdit('') } }, 'Remove', <Text color="error">Remove</Text>)}
      {Btn(els, d, { key: 'proj-remove-no', plain: true, onPress: () => d.onStartEdit('') }, 'Cancel', <Text>Cancel</Text>)}
    </Box>
  ) : null
  const full = d.mode === 'full'
  const state = stateOf(d)
  const shape = shapeOf(d)
  const active = d.board.tracks.filter(t => !setAside(t))
  const going = active.filter(started).length
  const heldN = d.board.tracks.filter(t => t.hold && !t.archived).length
  const backlogN = d.board.tracks.filter(t => t.backlog && !t.hold && !t.archived).length + backlogItems(d.board).length
  const off = d.board.secondModel?.off === true
  // Two words side by side, the one in force in brackets: Focus | Full, Manual | Priority, List | Days | Chains.
  const choice = <T extends string>(key: string, options: [T, string][], now: T, on: ((v: T) => void) | undefined) =>
    options.map(([v, label]) =>
      Btn(
        els,
        d,
        { key: `${key}-${v}`, plain: true, onPress: () => on?.(v) },
        now === v ? `[${label}]` : ` ${label} `,
        now === v ? <Text><Text bold>{`[${label}]`}</Text></Text> : <Text><Text dimColor>{` ${label} `}</Text></Text>,
      ),
    )
  const label = (text: string) => <Text dimColor>{text.padEnd(8)}</Text>
  return (
    <Box key="header-wrap" flexDirection="column">
      <Box key="title" flexDirection="row" gap={1} marginBottom={1}>
        <Text bold>Roadmap</Text>
        <Box flexGrow={1} />
        {full
          ? Btn(
              els,
              d,
              { key: 'second-model', plain: true, onPress: () => d.onSecondModel?.(off) },
              off ? '⚖ 2nd model: off' : '⚖ 2nd model: on',
              <Text><Text dimColor>{off ? '⚖ 2nd model: off' : '⚖ 2nd model: on'}</Text></Text>,
            )
          : null}
        {full && shape !== 'chains' && state !== 'notes'
          ? (() => {
              const label = `⧉ Copy ${shape === 'days' ? 'days' : state === 'tracks' || state === 'todo' ? 'tracks' : state === 'hold' ? 'on hold' : state}`
              return Btn(els, d, { key: 'copy-all', plain: true, onPress: (press: any) => d.onCopyAll(press?.surface ?? 'desktop') }, label, <Text><Text dimColor>{label}</Text></Text>)
            })()
          : null}
        {choice('mode', [['focus', 'Focus'], ['full', 'Full']], full ? 'full' : 'focus', d.onMode)}
      </Box>
      {picker ? (
        <Box key="project-row" flexDirection="row" gap={1}>
          {label('Project')}
          {picker}
        </Box>
      ) : null}
      {confirm}
      <Box key="header" flexDirection="row" flexWrap="wrap" columnGap={1} marginBottom={1}>
        {label('Tracks')}
        {tab('tracks', `In progress ${going}`)}
        {tab('todo', `To do ${active.length - going}`)}
        {tab('hold', `On hold ${heldN}`)}
        {tab('backlog', `Backlog ${backlogN}`)}
        {tab('done', `Done ${d.board.tracks.filter(t => t.archived && trackDone(t)).length}`)}
        {tab('notes', 'Notes')}
      </Box>
      {off ? (
        <Box key="second-off" flexDirection="row" gap={1} marginBottom={1}>
          {Line(els, 'second-off-line', [
            { text: '⚖↓ ', color: 'warning' },
            { text: 'No second model — steps that ask for a cross-model review take a fresh chat\'s review', main: true, dim: true },
          ])}
        </Box>
      ) : null}
      {full && (state === 'tracks' || state === 'todo') ? (
        <Box key="shape-row" flexDirection="row" gap={1} marginBottom={1}>
          {label('View')}
          {choice('shape', [['list', 'List'], ['days', 'Days'], ['chains', 'Chains']], shape, v => {
            // A stored Days or Chains tab gives way to the shape the person picks now.
            if (d.view === 'days' || d.view === 'chains') d.onView('tracks')
            d.onShape?.(v)
          })}
          {shape === 'list' ? <Text dimColor>{'   Sort'}</Text> : null}
          {shape === 'list' ? choice('sort', [['manual', 'Manual'], ['priority', 'Priority']], d.sort ?? 'manual', d.onSort) : null}
        </Box>
      ) : null}
    </Box>
  )
}

/** Copies a step as "#track/id title", ready to paste into a prompt: the same as a step row's Copy. */
function copyStep(els: Els, d: PaneData, st: { track: string; id: string; title: string }) {
  const { Text } = els
  return Btn(
    els,
    d,
    { key: `ncopy-${st.track}-${st.id}`, plain: true, onPress: (press: any) => d.onCopyText(`#${st.track}/${st.id} ${st.title}`, press?.surface ?? 'desktop') },
    'Copy',
    <Text><Text dimColor>Copy</Text></Text>,
  )
}

/** " · track closed" and the like, for a track out of the open list; '' for an open one. */
function trackNote(d: PaneData, track: string): string {
  const t = d.board.tracks.find(x => x.name === track)
  return t?.archived ? ' · track closed' : t?.hold ? ' · track on hold' : t?.backlog ? ' · track in backlog' : ''
}

/** The same after a step that waits for the person although it, or its track, is set aside. */
function shelvedNote(d: PaneData, st: RoadmapStep): { text: string; dim: true }[] {
  const text = trackNote(d, st.track) || (st.backlog ? ' · in backlog' : '')
  return text ? [{ text, dim: true }] : []
}

/** One step that waits for the person's word, with its reason or evidence and the two answers. */
function awaitingStep(els: Els, d: PaneData, st: RoadmapStep) {
  const { Box, Text, Button } = els
  return (
    <Box key={`await-${st.track}-${st.id}`} flexDirection="column" marginTop={1}>
      {Line(els, `await-line-${st.track}-${st.id}`, [
        { text: '◆ ', color: 'permission' },
        { text: `${st.track}/${st.id} `, bold: true },
        { text: st.title, main: true },
        ...shelvedNote(d, st),
      ])}
      {st.reviewPending ? (
        <Text dimColor wrap="truncate-end">{`   waits for ${whoseReview(st, d.board.secondModel?.off)}${st.review?.independence === 'cross-model' && !d.board.secondModel?.off ? ` — a model other than ${family(st.implementer?.actor)} must review it` : ''}${st.reviewState === 'failed' ? `; the last one failed${roundOf(st, st.reviews[st.reviews.length - 1])}` : ''}`}</Text>
      ) : st.reviewState === 'reviewed' && st.passedReview ? (
        <Text dimColor wrap="truncate-end">{`   ⚖ ${st.passedReview.verdict} by ${st.passedReview.actor}${st.passedReview.via ? ` (${st.passedReview.via})` : ''}${roundOf(st, st.passedReview)}${declaredText(st.passedReview) ? ` · ${declaredText(st.passedReview)}` : ''}${st.passedReview.evidence ? ` — ${st.passedReview.evidence}` : ''}`}</Text>
      ) : st.proposed === 'moved' ? (
        <Text dimColor wrap="truncate-end">{st.moveProblem
          ? `   proposes moving it to ${st.movedTo ?? '?'}, but ${st.moveProblem} — reject it, or ask for another target`
          : `   proposes moving it to ${st.movedTo ?? '?'}: ${st.moveReason ?? 'no reason given'}${st.lastBy ? ` · by ${st.lastBy}` : ''}`}</Text>
      ) : st.proposed === 'skipped' ? (
        <Text dimColor wrap="truncate-end">{`   proposes skipping: ${st.skipReason ?? 'no reason given'}${st.lastBy ? ` · by ${st.lastBy}` : ''}`}</Text>
      ) : st.evidence || st.lastBy ? (
        <Text dimColor wrap="truncate-end">{`   ${st.evidence ?? `by ${st.lastBy}`}${(st.history?.length ?? 0) > 1 ? ` · +${st.history!.length - 1} earlier` : ''}`}</Text>
      ) : null}
      {reviewNotes(els, st)}
      <Box flexDirection="row" gap={1} marginTop={0}>
        <Text>{'  '}</Text>
        {st.moveProblem ? null : (
        <Button
          key={`ok-${st.track}-${st.id}`}
          variant="primary"
          onPress={() =>
            st.proposed === 'skipped'
              ? d.onSkip(st.track, st.id, st.skipReason ?? '')
              : st.proposed === 'moved'
                ? d.onMove(st.track, st.id, st.movedTo ?? '', st.moveReason ?? '')
                : d.onDecide(st.track, st.id, 'done')
          }
        >
          {st.proposed === 'skipped'
            ? 'Confirm skip'
            : st.proposed === 'moved'
              ? 'Confirm move'
              : st.reviewPending
                ? st.reviewState === 'failed'
                  ? 'Confirm despite the failed review'
                  : `Confirm without ${whoseReview(st, d.board.secondModel?.off)}`
                : 'Confirm ✓'}
        </Button>
        )}
        <Button
          key={`no-${st.track}-${st.id}`}
          onPress={() => d.onDecide(st.track, st.id, st.proposed === 'skipped' || st.proposed === 'moved' ? 'todo' : 'failed')}
        >
          Reject
        </Button>
        {copyStep(els, d, st)}
      </Box>
    </Box>
  )
}

/**
 * Proposed moves, or skips, of one track, answered together. Folded to one line; the button that confirms
 * them all comes with the list, so what it covers is always in sight. Each can still be answered on its own.
 */
function proposalGroup(els: Els, d: PaneData, g: ProposalGroup) {
  const { Box, Text, Button } = els
  const id = `${g.track}-${g.kind}`
  // No track has an empty name, so this never meets a phase's own key.
  const fold = `::needs::${g.track}::${g.kind}`
  const open = d.phaseOpen[fold] === true
  const what = `${g.steps.length} ${g.kind === 'moved' ? 'moves' : 'skips'}`
  return (
    <Box key={`group-${id}`} flexDirection="column" marginTop={1}>
      <Box flexDirection="row" gap={1}>
        {Btn(
          els,
          d,
          { key: `groupfold-${id}`, plain: true, onPress: () => d.onTogglePhase(fold, !open) },
          `${open ? '▾' : '▸'} ◆ ${g.track} · ${what} to confirm`,
          <Text><Text dimColor>{open ? '▾ ' : '▸ '}</Text><Text color="permission">◆ </Text><Text bold>{g.track}</Text>{` · ${what} to confirm`}</Text>,
        )}
        {trackNote(d, g.track) ? <Text dimColor>{trackNote(d, g.track)}</Text> : null}
      </Box>
      {open ? (
        <Box flexDirection="row" gap={1}>
          <Text>{'  '}</Text>
          <Button
            key={`okall-${id}`}
            variant="primary"
            onPress={() => d.onConfirmAll(g.track, g.kind, g.steps.map(s => (g.kind === 'moved' ? { id: s.id, to: s.movedTo, reason: s.moveReason } : { id: s.id, reason: s.skipReason })))}
          >
            {`Confirm all ${what}`}
          </Button>
        </Box>
      ) : null}
      {open ? g.steps.map(st => awaitingStep(els, d, st)) : null}
    </Box>
  )
}

function needsYou(els: Els, d: PaneData) {
  const { Box, Text, Button } = els
  const needs = attention(d.board)
  const { groups, single } = groupProposals(needs.awaiting)
  const order = d.board.proposedOrder
  // No Codex found and steps that wait for another model: say once that the person can turn it off.
  const crossWaiting =
    d.codexInstalled === false && !d.board.secondModel && !d.hintDismissed
      ? d.board.tracks.filter(t => !setAside(t)).flatMap(t => t.steps).filter(s => s.review?.required && s.review.independence === 'cross-model' && s.reviewState !== 'satisfied' && s.reviewState !== 'reviewed' && !s.backlog && s.status !== 'done' && s.status !== 'skipped' && s.status !== 'moved').length
      : 0
  if (needs.awaiting.length + needs.failed.length + needs.stale.length + needs.brokenMoves.length + needs.unblocked.length === 0 && !order && !crossWaiting) return null
  const extra = (
    <Box key="needs-extra" flexDirection="column">
      {order ? (
        <Box key="order" flexDirection="column" marginTop={1}>
          {Line(els, 'order-line', [
            { text: '↕ ', color: 'suggestion' },
            { text: `${order.by} proposes an order: `, dim: true },
            { text: order.tracks.join(' → '), main: true },
          ])}
          <Box flexDirection="row" gap={1}>
            <Text>{'  '}</Text>
            <Button key="order-ok" variant="primary" onPress={() => d.onOrder?.(order.tracks)}>
              Accept order
            </Button>
            <Button key="order-no" onPress={() => d.onOrder?.([])}>
              Reject
            </Button>
          </Box>
        </Box>
      ) : null}
      {crossWaiting ? (
        <Box key="no-codex" flexDirection="column" marginTop={1}>
          {Line(els, 'no-codex-line', [
            { text: '⚖ ', color: 'warning' },
            { text: `No second model found here (no Codex) — ${crossWaiting} step${crossWaiting === 1 ? '' : 's'} wait${crossWaiting === 1 ? 's' : ''} for a cross-model review`, main: true },
          ])}
          <Box flexDirection="row" gap={1}>
            <Text>{'  '}</Text>
            <Button key="no-codex-off" onPress={() => d.onSecondModel?.(false)}>
              No second model here
            </Button>
            <Button key="no-codex-keep" onPress={() => d.onDismissHint?.()}>
              Keep it
            </Button>
          </Box>
        </Box>
      ) : null}
    </Box>
  )
  const titleOf = (track: string) => d.board.tracks.find(t => t.name === track)?.title ?? track
  return (
    <Box key="attention" flexDirection="column" marginBottom={1}>
      <Box flexDirection="row" gap={2}>
        <Text bold>Needs you</Text>
        {needs.awaiting.length ? <Text color="permission">{`◆ ${needs.awaiting.length} to confirm`}</Text> : null}
        {needs.failed.length ? <Text color="error">{`✗ ${needs.failed.length} failed`}</Text> : null}
        {needs.stale.length ? <Text color="warning">{`◌ ${needs.stale.length} stale`}</Text> : null}
        {needs.brokenMoves.length ? <Text color="warning">{`↪ ${needs.brokenMoves.length} move${needs.brokenMoves.length === 1 ? '' : 's'} going nowhere`}</Text> : null}
        {needs.unblocked.length ? <Text color="suggestion">{`▸ ${needs.unblocked.length} unblocked today`}</Text> : null}
      </Box>
      {extra}
      {needs.brokenMoves.map(st => (
        <Box key={`broken-${st.track}-${st.id}`} flexDirection="column" marginTop={1}>
          {Line(els, `broken-line-${st.track}-${st.id}`, [
            { text: '↪ ', color: 'warning' },
            { text: `${st.track}/${st.id} `, bold: true },
            { text: st.title, main: true },
            ...shelvedNote(d, st),
          ])}
          <Text dimColor wrap="truncate-end">{`   moved to ${st.movedTo ?? '?'}, but the moves end nowhere (a loop, or a step gone) — its dependents stay blocked`}</Text>
          <Box flexDirection="row" gap={1}>
            <Text>{'  '}</Text>
            <Button key={`unmove-${st.track}-${st.id}`} onPress={() => d.onCycle(st.track, st.id, 'todo')}>
              Undo move
            </Button>
            {copyStep(els, d, st)}
          </Box>
        </Box>
      ))}
      {needs.stale.map(st => (
        <Box key={`stale-${st.track}-${st.id}`} flexDirection="column" marginTop={1}>
          {Line(els, `stale-line-${st.track}-${st.id}`, [
            { text: '◌ ', color: 'warning' },
            { text: `${st.track}/${st.id} `, bold: true },
            { text: st.title, main: true },
          ])}
          <Text dimColor wrap="truncate-end">{`   running for ${st.startedAt ? duration(d.now - st.startedAt) : 'a while'}, nobody on it since ${st.lastAt ? when(st.lastAt, d.now, d.tz) : 'long ago'}${st.lastBy ? ` · last ${st.lastBy}` : ''}`}</Text>
          <Box flexDirection="row" gap={1}>
            <Text>{'  '}</Text>
            <Button key={`stale-todo-${st.track}-${st.id}`} onPress={() => d.onCycle(st.track, st.id, 'todo')}>
              Back to todo
            </Button>
            <Button key={`stale-done-${st.track}-${st.id}`} onPress={() => d.onCycle(st.track, st.id, 'done')}>
              Done ✓
            </Button>
            {copyStep(els, d, st)}
          </Box>
        </Box>
      ))}
      {groups.map(g => proposalGroup(els, d, g))}
      {single.map(st => awaitingStep(els, d, st))}
      {needs.unblocked.length ? (
        <Box key="unblocked" flexDirection="column" marginTop={1}>
          {needs.unblocked.slice(0, 5).map(st =>
            Line(els, `unblocked-${st.track}-${st.id}`, [
              { text: '▸ ', color: 'suggestion' },
              { text: `${st.track}/${st.id} `, bold: true },
              { text: st.title, main: true },
              { text: `  free since ${st.unblockedAt ? when(st.unblockedAt, d.now, d.tz) : 'today'}${st.checkpoint ? ' · checkpoint' : ''}`, dim: true },
            ]),
          )}
          {needs.unblocked.length > 5 ? <Text dimColor>{`  … ${needs.unblocked.length - 5} more`}</Text> : null}
        </Box>
      ) : null}
    </Box>
  )
}

/**
 * Whether a search finds `text`: every word of the query, in any order, ignoring case and accents
 * ("gesla" finds "gęślą").
 */
export function matches(text: string, query: string): boolean {
  const plain = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const hay = plain(text)
  return plain(query).split(/\s+/).filter(Boolean).every(w => hay.includes(w))
}

/** The search above the tracks: what to show for a query, and the box itself. */
function searchBox(els: Els, d: PaneData) {
  const { Box, Text, Input } = els
  if (!Input || !d.onSearch) return null
  return (
    <Box key="search-row" flexDirection="row" gap={1} marginTop={1} marginBottom={1}>
      <Box flexGrow={1} flexShrink={1} minWidth={0}>
        <Input
          key="search"
          placeholder="Search tracks and steps"
          value={d.search ?? ''}
          onInput={(value: string) => d.onSearch?.(value)}
          onSubmit={(value: string) => d.onSearch?.(value.trim())}
        />
      </Box>
      {d.search
        ? Btn(els, d, { key: 'search-clear', plain: true, onPress: () => d.onSearch?.('') }, 'Clear', <Text><Text dimColor>✕ Clear</Text></Text>)
        : null}
    </Box>
  )
}

/** The Tracks view: every track, or under a search the tracks and steps it finds. */
/**
 * Tracks under their project, in the board's one order (where the person put them). This chat's project
 * comes first; tracks in no project last. With no project at all there is nothing to group by.
 */
function byProject(d: PaneData, tracks: RoadmapTrack[]): { key: string | undefined; name: string; tracks: RoadmapTrack[] }[] {
  const projects = orderProjects(d.board.projects ?? [], d.board.projectOrder, d.here)
  const keys = [...new Set(tracks.map(t => t.project))].sort(
    (a, b) => Number(a === undefined) - Number(b === undefined) || projects.findIndex(p => p.key === a) - projects.findIndex(p => p.key === b),
  )
  return keys.map(key => ({
    key,
    name: key === undefined ? 'No project' : (projects.find(p => p.key === key)?.name ?? key),
    tracks: tracks.filter(t => t.project === key),
  }))
}

function tracksView(els: Els, d: PaneData) {
  const { Box, Text } = els
  const q = (d.search ?? '').trim()
  if (!q) {
    // With nothing started yet, In progress shows what there is to do rather than an empty list.
    const asked = stateOf(d) === 'todo' ? 'todo' : 'tracks'
    const fallback = asked === 'tracks' && openTracks(d, 'tracks').length === 0
    const shown = openTracks(d, fallback ? 'todo' : asked)
    const groups = byProject(d, shown)
    const named = groups.some(g => g.key !== undefined)
    if (!shown.length) {
      return [
        searchBox(els, d),
        <Text key="none-here" dimColor>
          {asked === 'tracks' ? 'No open tracks.' : 'Nothing waits to start: every open track has begun (In progress).'}
        </Text>,
      ]
    }
    return [
      searchBox(els, d),
      fallback ? <Text key="none-started" dimColor>Nothing has started yet — the tracks to do:</Text> : null,
      ...groups.map(g => (
        <Box key={`group-${g.key ?? '-'}`} flexDirection="column">
          {named ? (
            <Box flexDirection="row" gap={1} marginBottom={1}>
              <Text bold>{g.name}</Text>
              <Text dimColor>{`${g.tracks.length} track${g.tracks.length === 1 ? '' : 's'}`}</Text>
            </Box>
          ) : null}
          {/* Moving a track up or down means something only where the person's order is what shows. */}
          {g.tracks.map(t => trackCard(els, d, t, undefined, d.mode === 'full' && d.sort !== 'priority' ? g.tracks : undefined))}
        </Box>
      )),
    ]
  }
  // A search looks everywhere in the project shown, backlog and archive included: finding is the point.
  const found = d.board.tracks
    .map(t => {
      const whole = matches(`${t.name} ${t.title}`, q)
      const hits = t.steps.filter(s => !movedAway(s) && matches(`${t.name}/${s.id} ${s.title}`, q)).map(s => s.id)
      return { t, whole, hits }
    })
    .filter(x => x.whole || x.hits.length)
  const steps = found.reduce((n, x) => n + x.hits.length, 0)
  return [
    searchBox(els, d),
    <Text key="search-count" dimColor>
      {found.length
        ? `${found.length} track${found.length === 1 ? '' : 's'}${steps ? `, ${steps} step${steps === 1 ? '' : 's'}` : ''} match "${q}"`
        : `Nothing matches "${q}"`}
    </Text>,
    ...found.map(x => (x.whole ? trackCard(els, d, x.t) : trackCard(els, d, x.t, new Set(x.hits)))),
  ]
}

/**
 * One track; `only` narrows it to those steps, opened (what a search found). `siblings`, the tracks shown
 * with it in order, lets the person move it among them.
 */
function trackCard(els: Els, d: PaneData, t: RoadmapTrack, only?: Set<string>, siblings?: RoadmapTrack[]) {
  const { Box, Text, Button } = els
  const { done, total } = progress(t)
  const pct = total ? Math.round((done / total) * 100) : 0
  const finished = trackDone(t)
  const menuOpen = d.editing === `menu:${t.name}`
  const isOpen = only ? true : d.expanded.includes(t.name) && ((d.fit ?? 0) < 3 || d.focus.split('/')[0] === t.name)
  // A step moved elsewhere for good shows only where it went.
  const active = t.steps.filter(s => !s.backlog && !movedAway(s))
  // A track set aside whole keeps its backlog with it; any other's set-aside steps are in the project's backlog.
  const shelved = t.backlog ? t.steps.filter(s => s.backlog && !movedAway(s) && (!only || only.has(s.id))).sort(byPriority) : []
  const blocked = active.filter(s => s.status === 'blocked').length
  const running = t.steps.filter(s => s.status === 'running').length
  const awaiting = t.steps.filter(s => s.status === 'awaiting').length
  const lowered = t.steps.filter(s => s.lowered || s.passedReview?.noSecondModel).length
  const live = d.board.sessions.filter(s => s.isLive && s.track === t.name).length
  const chips = [
    running ? `◐ ${running}` : '',
    awaiting ? `◆ ${awaiting}` : '',
    // Steps that pass a weaker review than they were laid out for: the person lowered it.
    lowered ? `⚖↓ ${lowered}` : '',
    blocked ? `⊘ ${blocked}` : '',
    live ? `● ${live} live` : '',
    shelved.length ? `${shelved.length} in backlog` : '',
    // What to pick up, and how long the road still is — in steps, never days.
    t.next ? `▸ next ${t.next.slice(t.name.length + 1)}` : '',
    (t.longest ?? 0) > 1 ? `chain ${t.longest}` : '',
  ].filter(Boolean)
  return (
    <Box key={`track-${t.name}`} flexDirection="column" marginBottom={1}>
      <Box flexDirection="row" gap={1}>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          {Btn(els, d, { key: `fold-${t.name}`, plain: true, onPress: () => d.onToggle(t.name) }, `${isOpen ? '▾' : '▸'} ${t.title}`, <Text>{`${isOpen ? '▾' : '▸'} `}
            <Text bold color={finished ? 'success' : undefined}>
              {t.title}
            </Text></Text>)}
        </Box>
        {/* One quiet "⋯" holds the track's actions, so they never crowd its title out. */}
        <Box flexDirection="row" display={d.canDraw && !menuOpen ? 'none' : 'flex'} hover={d.canDraw && !menuOpen ? { display: 'flex' } : undefined}>
          {Btn(
            els,
            d,
            { key: `tmenu-${t.name}`, plain: true, onPress: () => d.onStartEdit(menuOpen ? '' : `menu:${t.name}`) },
            menuOpen ? '✕' : '⋯',
            <Text><Text dimColor>{menuOpen ? '✕' : '⋯'}</Text></Text>,
          )}
        </Box>
        {/* A finished track offers to close it outright: that is the usual next step for it. */}
        {!t.archived && finished
          ? Btn(els, d, { key: `tarchive-${t.name}`, plain: true, onPress: () => d.onArchive(t.name, true) }, 'Close', <Text><Text color="success">Close</Text></Text>)
          : null}
        {t.archived
          ? Btn(els, d, { key: `tunarchive-${t.name}`, plain: true, onPress: () => d.onArchive(t.name, false, false) }, finished ? 'Reopen' : 'Resume', <Text><Text color="suggestion">{finished ? '↺ Reopen' : '↺ Resume'}</Text></Text>)
          : null}
        {t.hold && !t.archived && d.onTrackHold
          ? Btn(els, d, { key: `tresume-${t.name}`, plain: true, onPress: () => d.onTrackHold?.(t.name, null) }, '▶ Resume', <Text><Text color="suggestion">▶ Resume</Text></Text>)
          : null}
        {t.backlog && !t.hold ? (
          Btn(els, d, { key: `trestore-${t.name}`, plain: true, onPress: () => d.onTrackBacklog(t.name, false) }, "Restore", <Text><Text color="suggestion">↺ Restore</Text></Text>)
        ) : null}
        {/* A priority shows only once set, in its colour; it is set under "⋯". */}
        {t.priority ? <Text bold color={PRIO_COLOR[t.priority]}>{t.priority}</Text> : null}
        {/* Done is done: every step finished, skipped or moved, whatever was decided on the way, or the
            person said so. An abandoned track says where it stopped. */}
        {finished ? (
          <Text bold color="success">✓ Done</Text>
        ) : t.archived ? (
          <Text dimColor>{`closed at ${pct}%`}</Text>
        ) : (
          <Text bold>{`${pct}%`}</Text>
        )}
        <Text dimColor>{`${done}/${total}`}</Text>
      </Box>
      {menuOpen ? trackMenu(els, d, t, finished, siblings) : null}
      {d.editing === `hold:${t.name}` && els.Input ? holdInput(els, d, t) : null}
      {t.hold && !t.archived ? Line(els, `hold-${t.name}`, [{ text: '⏸ ', color: 'warning' }, { text: 'Resume when: ', dim: true }, { text: t.hold, main: true }]) : null}
      {Bar(els, d, `bar-${t.name}`, active)}
      {Row(els, `meta-${t.name}`, <Text dimColor wrap="truncate-end">{momentum(t, d) || t.name}</Text>, chips.join('  '))}
      {isOpen &&
        t.phases.map(p => {
          const own = active.filter(s => p.stepIds.includes(s.id) && (!only || only.has(s.id)))
          const pDone = own.filter(s => s.status === 'done').length
          if (own.length === 0) return null
          // A phase with work left, or holding this chat's step, starts open; a finished one starts
          // closed. A hand toggle in this chat wins over the default.
          const finished = own.every(s => s.status === 'done' || s.status === 'skipped' || s.status === 'moved')
          const holds = own.some(s => d.focus === `${t.name}/${s.id}`)
          const pkey = `${t.name}::${p.name}`
          const open = only ? true : (d.phaseOpen[pkey] ?? (!finished || holds))
          return (
            <Box key={`phase-${t.name}-${p.name}`} flexDirection="column" marginTop={1}>
              {Row(
                els,
                `ph-${t.name}-${p.name}`,
                Btn(
                  els,
                  d,
                  { key: `phasefold-${pkey}`, plain: true, onPress: () => d.onTogglePhase(pkey, !open) },
                  `${open ? '▾' : '▸'} ${p.name}`,
                  <Text>
                    <Text dimColor>{`${open ? '▾' : '▸'} `}</Text>
                    <Text dimColor bold color={finished ? 'success' : undefined}>
                      {p.name}
                    </Text>
                  </Text>,
                ),
                `${pDone}/${own.length}`,
              )}
              {open
                ? (() => {
                    // Closed steps at the top fold into one line, so the open ones below are in sight.
                    const lead = only ? [] : closedLead(d, t, own)
                    const ckey = `${pkey}::closed`
                    const unfolded = d.phaseOpen[ckey] === true
                    const f = fitSteps(d, (x: RoadmapStep) => `${t.name}/${x.id}`, unfolded ? own : own.filter(s => !lead.includes(s)))
                    const failed = lead.filter(s => s.reviewState === 'failed').length
                    const label = `${unfolded ? '▾' : '▸'} ${lead.length} closed`
                    const fold = lead.length
                      ? Btn(
                          els,
                          d,
                          { key: `closedfold-${pkey}`, plain: true, onPress: () => d.onTogglePhase(ckey, !unfolded) },
                          `${label}${failed ? ` · ${failed} review failed` : ''}`,
                          <Text>
                            <Text color="success">✓ </Text>
                            <Text dimColor>{label}</Text>
                            {failed ? <Text color="error">{` · ${failed} review failed`}</Text> : null}
                          </Text>,
                        )
                      : null
                    return [fold, ...f.shown.map(s => stepRow(els, d, t, s)), moreLine(els, `more-${pkey}`, f.hidden)]
                  })()
                : null}
            </Box>
          )
        })}
      {isOpen && shelved.length ? (
        <Box key={`shelf-${t.name}`} flexDirection="column" marginTop={1}>
          {Row(els, `shelf-h-${t.name}`, <Text dimColor bold>Backlog</Text>, `${shelved.length} set aside`)}
          {(() => {
            const f = fitSteps(d, (x: RoadmapStep) => `${t.name}/${x.id}`, shelved)
            return [...f.shown.map(s => stepRow(els, d, t, s)), moreLine(els, `more-shelf-${t.name}`, f.hidden)]
          })()}
        </Box>
      ) : null}
      {isOpen && els.Input ? (
        <Box flexDirection="row" marginTop={1}>
          <els.Input
            key={`add-${t.name}`}
            placeholder="+ Add an item, Enter to save"
            value=""
            onSubmit={(value: string) => {
              if (value.trim()) d.onAdd(t.name, value.trim())
            }}
          />
        </Box>
      ) : null}
      {isOpen ? (
        <Box flexDirection="row" marginTop={1}>
          <Button key={`copy-${t.name}`} plain onPress={(press: any) => d.onCopyTrack(t.name, press?.surface ?? 'desktop')}>
            ⧉ Copy as Markdown
          </Button>
        </Box>
      ) : null}
    </Box>
  )
}

function stepRow(els: Els, d: PaneData, t: RoadmapTrack, s: RoadmapStep) {
  const { Box, Text, Button, Input } = els
  const ref = `${t.name}/${s.id}`
  if (d.editing === `skip:${ref}` && Input) {
    return (
      <Box key={`step-${ref}`} flexDirection="row" gap={1}>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Input
            key={`skip-${ref}`}
            placeholder={`Why skip ${s.id}? Enter to skip`}
            value=""
            autoFocus
            onSubmit={(value: string) => {
              if (value.trim()) d.onSkip(t.name, s.id, value.trim())
              d.onStartEdit('')
            }}
          />
        </Box>
        <Button key={`cancel-skip-${ref}`} plain onPress={() => d.onStartEdit('')}>
          Cancel
        </Button>
      </Box>
    )
  }
  if (d.editing === `take:${ref}` && d.onTake) return takePicker(els, d, t, s)
  if (d.editing === `label:${ref}` && Input && d.onLabel) {
    return (
      <Box key={`step-${ref}`} flexDirection="row" gap={1}>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Input
            key={`label-${ref}`}
            placeholder={`Label for ${s.id}: a topic, Enter to save (empty: ${t.name})`}
            value={s.label ?? ''}
            autoFocus
            onSubmit={(value: string) => {
              if ((value.trim() || null) !== (s.label ?? null)) d.onLabel?.(t.name, s.id, value.trim() || null)
              d.onStartEdit('')
            }}
          />
        </Box>
        <Button key={`cancel-label-${ref}`} plain onPress={() => d.onStartEdit('')}>
          Cancel
        </Button>
      </Box>
    )
  }
  if (d.editing === `rev:${ref}` && d.onReviewPolicy) return reviewPicker(els, d, t, s)
  const why = d.editing.startsWith('revwhy:') && d.editing.endsWith(`:${ref}`) ? d.editing.split(':') : undefined
  if (why && Input && d.onReviewPolicy) {
    const policy = pickedPolicy(why[1] ?? '', why[2] ?? '')
    return (
      <Box key={`step-${ref}`} flexDirection="row" gap={1}>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Input
            key={`revwhy-${ref}`}
            placeholder={`Why lower ${s.id} to ${policyShort(policy)}? Enter to save`}
            value=""
            autoFocus
            onSubmit={(value: string) => {
              if (value.trim()) d.onReviewPolicy?.(t.name, s.id, policy, value.trim())
              d.onStartEdit('')
            }}
          />
        </Box>
        <Button key={`cancel-revwhy-${ref}`} plain onPress={() => d.onStartEdit('')}>
          Cancel
        </Button>
      </Box>
    )
  }
  if (d.editing === ref && Input) {
    return (
      <Box key={`step-${ref}`} flexDirection="row" gap={1}>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Input
            key={`edit-${ref}`}
            value={s.title}
            autoFocus
            onSubmit={(value: string) => {
              if (value.trim() && value.trim() !== s.title) d.onRename(t.name, s.id, value.trim())
              d.onStartEdit('')
            }}
          />
        </Box>
        <Button key={`cancel-${ref}`} plain onPress={() => d.onStartEdit('')}>
          Cancel
        </Button>
      </Box>
    )
  }
  const right = stepRight(s, d)
  const menuOpen = d.editing === `smenu:${ref}`
  const row = (
    <Box key={menuOpen ? `steprow-${ref}` : `step-${ref}`} flexDirection="row" gap={1}>
      {Btn(els, d, { key: `cycle-${ref}`, plain: true, onPress: () => d.onCycle(t.name, s.id, nextStatus(s.status)) }, ICONS[s.status], <Text><Text color={COLOR[s.status]}>{ICONS[s.status]}</Text></Text>)}
      {/* A priority shows only once set; it is set under "⋯". */}
      {s.priority ? <Text bold color={PRIO_COLOR[s.priority]}>{s.priority}</Text> : null}
      {Line(els, `title-${ref}`, [
        { text: `${s.id}  ${s.title}`, main: true, dim: s.status === 'done' || s.status === 'skipped' || s.status === 'moved' || s.backlog, strike: s.status === 'skipped' },
        // In the project's backlog, an item filed under a topic still says which track it lies in.
        ...(s.backlog && s.label && s.label !== t.name ? [{ text: `  · ${t.name}`, dim: true }] : []),
        ...(s.review?.required
          ? [
              s.reviewState === 'satisfied' || (s.reviewState === 'reviewed' && s.status === 'done')
                ? { text: `  ⚖ ✓ ${s.reviews.length ? family(s.reviews[s.reviews.length - 1]!.actor) : ''}`.trimEnd(), color: 'success' }
                : s.reviewState === 'reviewed'
                  ? { text: `  ⚖ ${family(s.passedReview?.actor)} passed · confirm`, color: 'permission' }
                  : s.reviewState === 'failed'
                    ? { text: '  ⚖ ✗ review failed', color: 'error' }
                  : { text: `  ⚖ ${s.review.independence === 'cross-model' ? 'cross-model' : 'review'}`, color: 'subtle' },
            ]
          : []),
        ...(s.lowered ? [{ text: `  ⚖↓ ${policyShort(s.lowered.to)}`, color: 'warning' }] : []),
        ...(s.passedReview?.noSecondModel ? [{ text: '  ⚖↓ no 2nd model', color: 'warning' }] : []),
        ...(s.findingsOpen ? [{ text: '  findings: fixes unreviewed', color: 'warning' }] : []),
        ...(t.next === ref ? [{ text: '  ▸ next', color: 'suggestion' }] : []),
        ...(s.unblocks ? [{ text: `  ⇢${s.unblocks}`, dim: true }] : []),
        ...(s.addedBy ? [{ text: '  ✎ you', color: 'suggestion' }] : []),
        ...(d.focus === ref ? [{ text: '  ● this chat', color: 'warning' }] : []),
        ...d.board.sessions
          .filter(x => x.isLive && x.focus === ref && x.id !== d.me)
          .map(x => ({ text: `  ● ${shortTitle(x.title)}`, color: 'subtle' })),
      ])}
      {right ? (
        <Box flexShrink={2} minWidth={0} overflow="hidden">
          <Text
            dimColor={s.status !== 'awaiting'}
            color={s.status === 'awaiting' ? 'permission' : undefined}
            wrap="truncate-end"
          >
            {right}
          </Text>
        </Box>
      ) : null}
      {s.backlog && !t.backlog && d.onTake && s.status !== 'done' && s.status !== 'skipped'
        ? Btn(els, d, { key: `take-${ref}`, plain: true, onPress: () => d.onStartEdit(`take:${ref}`) }, '→ Track', <Text><Text color="suggestion">→ Track</Text></Text>)
        : s.backlog
          ? Btn(els, d, { key: `shelve-${ref}`, plain: true, onPress: () => d.onBacklog(t.name, s.id, false) }, 'Restore', <Text><Text color="suggestion">↺ Restore</Text></Text>)
          : null}
      {/* One quiet "⋯" holds the step's actions, so a long track stays light enough to draw. */}
      <Box flexDirection="row" display={d.canDraw && !menuOpen ? 'none' : 'flex'} hover={d.canDraw && !menuOpen ? { display: 'flex' } : undefined}>
        {Btn(
          els,
          d,
          { key: `smenu-${ref}`, plain: true, onPress: () => d.onStartEdit(menuOpen ? '' : `smenu:${ref}`) },
          menuOpen ? '✕' : '⋯',
          <Text><Text dimColor>{menuOpen ? '✕' : '⋯'}</Text></Text>,
        )}
      </Box>
    </Box>
  )
  return menuOpen ? (
    <Box key={`step-${ref}`} flexDirection="column">
      {row}
      {stepMenu(els, d, t, s)}
    </Box>
  ) : (
    row
  )
}

/** How many steps of one open list each tightness shows. */
const PER_FIT = [Infinity, 12, 4, 4]

const isClosed = (s: { status?: RoadmapStatus }) => s.status === 'done' || s.status === 'skipped' || s.status === 'moved'

/** Fewer closed steps than this at the top of a phase are not worth folding. */
const CLOSED_LEAD = 3

/** The closed steps at the top of a phase with work left, all but this chat's own: they fold into one line. */
function closedLead(d: PaneData, t: RoadmapTrack, list: RoadmapStep[]): RoadmapStep[] {
  const first = list.findIndex(s => !isClosed(s))
  const lead = list.slice(0, Math.max(first, 0)).filter(s => `${t.name}/${s.id}` !== d.focus)
  return lead.length >= CLOSED_LEAD ? lead : []
}

/**
 * At most as many steps as the pane's tightness allows, in their order: this chat's step always among
 * them, open steps before closed ones. And how many were left out.
 */
function fitSteps<T extends { id: string; status?: RoadmapStatus }>(d: PaneData, ref: (x: T) => string, list: T[]): { shown: T[]; hidden: number } {
  const cap = PER_FIT[d.fit ?? 0] ?? Infinity
  if (list.length <= cap) return { shown: list, hidden: 0 }
  const rank = (x: T) => (ref(x) === d.focus ? 0 : isClosed(x) ? 2 : 1)
  const kept = new Set([...list].sort((a, b) => rank(a) - rank(b)).slice(0, cap))
  const shown = list.filter(x => kept.has(x))
  return { shown, hidden: list.length - shown.length }
}

/** The line that stands for the steps a tight pane left out. */
function moreLine(els: Els, key: string, hidden: number) {
  const { Text } = els
  return hidden ? (
    <Text key={key} dimColor wrap="truncate-end">{`   … ${hidden} more step${hidden === 1 ? '' : 's'} — the search finds any of them`}</Text>
  ) : null
}

/** A step's actions, under it once "⋯" is pressed; each closes the row. */
function stepMenu(els: Els, d: PaneData, t: RoadmapTrack, s: RoadmapStep) {
  const { Box, Text } = els
  const ref = `${t.name}/${s.id}`
  const then = (act: () => void) => () => {
    act()
    d.onStartEdit('')
  }
  const open = s.status !== 'done' && s.status !== 'skipped' && s.status !== 'moved'
  // A proposed move or skip is confirmed as what it is, never as a plain "done": its target and reason
  // stand beside the two answers.
  const proposal = s.status === 'awaiting' && (s.proposed === 'moved' || s.proposed === 'skipped') ? s.proposed : undefined
  const confirm =
    proposal === 'moved'
      ? s.moveProblem
        ? null
        : Btn(
            els,
            d,
            { key: `cmove-${ref}`, plain: true, onPress: then(() => d.onMove(t.name, s.id, s.movedTo ?? '', s.moveReason ?? '')) },
            `Confirm move → ${s.movedTo ?? '?'}`,
            <Text><Text color="permission">{`Confirm move → ${s.movedTo ?? '?'}`}</Text></Text>,
          )
      : proposal === 'skipped'
        ? Btn(els, d, { key: `cskip-${ref}`, plain: true, onPress: then(() => d.onSkip(t.name, s.id, s.skipReason ?? '')) }, 'Confirm skip', <Text><Text color="permission">Confirm skip</Text></Text>)
        : null
  return (
    <Box key={`smenu-row-${ref}`} flexDirection="row" flexWrap="wrap" columnGap={2} marginLeft={4}>
      {proposal ? (
        <Text key={`sprop-${ref}`} dimColor wrap="truncate-end">
          {proposal === 'moved'
            ? s.moveProblem
              ? `move to ${s.movedTo ?? '?'}: ${s.moveProblem}`
              : `move to ${s.movedTo ?? '?'}: ${s.moveReason ?? 'no reason given'}`
            : `skip: ${s.skipReason ?? 'no reason given'}`}
        </Text>
      ) : null}
      {confirm}
      {proposal
        ? Btn(els, d, { key: `creject-${ref}`, plain: true, onPress: then(() => d.onDecide(t.name, s.id, 'todo')) }, 'Reject', <Text>Reject</Text>)
        : null}
      {open && !proposal
        ? // The person's own word: it also closes a checkpoint or a step awaiting confirmation.
          Btn(els, d, { key: `done-${ref}`, plain: true, onPress: then(() => d.onCycle(t.name, s.id, 'done')) }, 'Done ✓', <Text><Text color="success">Done ✓</Text></Text>)
        : null}
      {prioChip(els, d, t, s)}
      {Btn(
        els,
        d,
        { key: `scopy-${ref}`, plain: true, onPress: (press: any) => { d.onCopyText(`#${ref} ${s.title}`, press?.surface ?? 'desktop'); d.onStartEdit('') } },
        'Copy',
        <Text>Copy</Text>,
      )}
      {d.focus !== ref ? Btn(els, d, { key: `pin-${ref}`, plain: true, onPress: then(() => d.onPin(ref)) }, 'Pin', <Text>Pin</Text>) : null}
      {open && els.Input ? Btn(els, d, { key: `skipit-${ref}`, plain: true, onPress: () => d.onStartEdit(`skip:${ref}`) }, 'Skip', <Text>Skip</Text>) : null}
      {d.onReviewPolicy ? Btn(els, d, { key: `revpol-${ref}`, plain: true, onPress: () => d.onStartEdit(`rev:${ref}`) }, `⚖ Review: ${policyShort(s.review)}`, <Text>{`⚖ Review: ${policyShort(s.review)}`}</Text>) : null}
      {!s.backlog ? Btn(els, d, { key: `shelve-${ref}`, plain: true, onPress: then(() => d.onBacklog(t.name, s.id, true)) }, 'Backlog', <Text>Backlog</Text>) : null}
      {s.backlog && !t.backlog && d.onLabel && els.Input
        ? Btn(els, d, { key: `label-${ref}`, plain: true, onPress: () => d.onStartEdit(`label:${ref}`) }, `🏷 ${s.label ?? 'Label'}`, <Text>{`🏷 ${s.label ?? 'Label'}`}</Text>)
        : null}
      {s.addedBy ? Btn(els, d, { key: `rename-${ref}`, plain: true, onPress: () => d.onStartEdit(ref) }, 'Rename', <Text>✎ Rename</Text>) : null}
      {s.addedBy ? Btn(els, d, { key: `remove-${ref}`, plain: true, onPress: then(() => d.onRemove(t.name, s.id)) }, 'Remove', <Text>✕ Remove</Text>) : null}
    </Box>
  )
}

/** A policy from the picker's words: who reviews (`cross-model`, `other-session`, `any`, `none`) and how. */
function pickedPolicy(who: string, mode: string): RoadmapReviewPolicy {
  return who === 'none' ? { required: false } : policyOf({ required: true, independence: who, mode })!
}

/**
 * The person picks a step's review policy. Raising it is saved at once; lowering it asks why first, and the
 * step then shows it as lowered for as long as it stands.
 */
function reviewPicker(els: Els, d: PaneData, t: RoadmapTrack, s: RoadmapStep) {
  const { Box, Text } = els
  const ref = `${t.name}/${s.id}`
  const now = s.review
  const mode = now?.required ? (now.mode ?? 'standard') : 'standard'
  const choose = (who: string, m: string) => () => {
    const next = pickedPolicy(who, m)
    if (policyShort(next) === policyShort(now)) return d.onStartEdit('')
    // Lower in any part (who reviews, or how): the person says why, and it is recorded as lowered.
    const lowers = policyShort(stricter(now, next)) !== policyShort(next)
    if (lowers && els.Input) return d.onStartEdit(`revwhy:${who}:${m}:${ref}`)
    d.onReviewPolicy?.(t.name, s.id, next, '')
    d.onStartEdit('')
  }
  const options: [string, string][] = [
    ['cross-model', 'another model'],
    ['other-session', 'fresh chat'],
    ['any', 'any'],
    ['none', 'none'],
  ]
  return (
    <Box key={`step-${ref}`} flexDirection="row" flexWrap="wrap" columnGap={2}>
      <Text dimColor>{`⚖ ${s.id} review:`}</Text>
      {options.map(([who, label]) => {
        const here = who === 'none' ? !now?.required : now?.required && now.independence === who
        return Btn(els, d, { key: `revpick-${who}-${ref}`, plain: true, onPress: choose(who, mode) }, label, <Text bold={here} color={here ? 'suggestion' : undefined}>{`${here ? '● ' : ''}${label}`}</Text>)
      })}
      {now?.required
        ? Btn(
            els,
            d,
            { key: `revmode-${ref}`, plain: true, onPress: choose(now.independence ?? 'cross-model', mode === 'adversarial' ? 'standard' : 'adversarial') },
            mode === 'adversarial' ? 'adversarial: on' : 'adversarial: off',
            <Text>{mode === 'adversarial' ? 'adversarial: on' : 'adversarial: off'}</Text>,
          )
        : null}
      {Btn(els, d, { key: `revcancel-${ref}`, plain: true, onPress: () => d.onStartEdit('') }, 'Cancel', <Text>Cancel</Text>)}
    </Box>
  )
}

/** An agent with no sign of life for this long is listed as older, not as working. */
export const AGENT_QUIET_MS = 24 * 3600_000

/**
 * Who works now: the live chats and their running agents. An agent whose chat has given no sign for a day
 * is not working any more, whatever its last word was (its end was never written): it is counted as older.
 * Focus says it in one line; Full opens it on demand.
 */
function liveSection(els: Els, d: PaneData) {
  const { Box, Text } = els
  const sessions = d.board.sessions.filter(s => s.isLive && workingIn(d.board, s))
  const lastSign = (a: { session: string; startedAt: number }) => Math.max(a.startedAt, d.board.sessions.find(s => s.id === a.session)?.lastAt ?? 0)
  const running = d.board.agents.filter(a => a.status === 'running')
  const agents = running.filter(a => d.now - lastSign(a) < AGENT_QUIET_MS)
  const older = running.length - agents.length
  if (sessions.length + agents.length + older === 0) return null
  const counts = `${sessions.length} session${sessions.length === 1 ? '' : 's'} · ${agents.length} agent${agents.length === 1 ? '' : 's'}`
  if (d.mode !== 'full') {
    if (sessions.length + agents.length === 0) return null
    return (
      <Box key="live" marginTop={1}>
        <Text dimColor>{`${counts} working · Full shows more`}</Text>
      </Box>
    )
  }
  const open = d.liveOpen === true
  return (
    <Box key="live" flexDirection="column" marginTop={1}>
      <Box key="live-head" flexDirection="row" gap={1}>
        {Btn(
          els,
          d,
          { key: 'live-toggle', plain: true, onPress: () => d.onLiveOpen?.(!open) },
          `${open ? '▾' : '▸'} Working now`,
          <Text><Text bold>{`${open ? '▾' : '▸'} Working now`}</Text></Text>,
        )}
        <Text dimColor>{counts}</Text>
        <Box flexGrow={1} />
        {older ? <Text dimColor>{`${older} older hidden`}</Text> : null}
      </Box>
      {open
        ? sessions.map(s =>
            Row(
              els,
              `s-${s.id}`,
              Line(els, `s-line-${s.id}`, [
                { text: '● ', color: 'warning' },
                { text: `${s.title}${s.id === d.me ? ' (this)' : ''}`, main: true },
              ]),
              s.activity ? `→ ${s.activity}` : s.track,
            ),
          )
        : null}
      {open
        ? agents.map(a =>
            Row(
              els,
              `a-${a.id}`,
              Line(els, `a-line-${a.id}`, [
                { text: '  ◐ ', color: 'warning' },
                { text: a.description, main: true },
              ]),
              [a.step ? `${a.track}/${a.step}` : '', a.activity ? `→ ${a.activity}` : `${duration(d.now - a.startedAt)}`]
                .filter(Boolean)
                .join(' · '),
            ),
          )
        : null}
    </Box>
  )
}

const KIND: Record<string, { icon: string; color: string }> = {
  done: { icon: '✓', color: 'success' },
  failed: { icon: '✗', color: 'error' },
  awaiting: { icon: '◆', color: 'permission' },
  skipped: { icon: '↷', color: 'subtle' },
  moved: { icon: '↪', color: 'subtle' },
  started: { icon: '◐', color: 'warning' },
  session: { icon: '●', color: 'subtle' },
  agent: { icon: '◇', color: 'subtle' },
}

function daysView(els: Els, d: PaneData) {
  const { Box, Text, Svg } = els
  const series = doneSeries(d.board, d.now, d.tz, 14)
  // A tight pane shows fewer days and fewer lines a day (see drawPaneFit).
  const fit = d.fit ?? 0
  const perDay = [12, 6, 3, 2][fit] ?? 2
  const list = days(d.board, d.now, d.tz, 14).slice(0, [14, 14, 7, 4][fit] ?? 4)
  return (
    <Box key="days" flexDirection="column">
      {Row(els, 'spark-h', <Text dimColor>Steps done, last 14 days</Text>, `${series.reduce((a, b) => a + b, 0)} total`)}
      {d.canDraw && Svg ? (
        <Svg key="spark" source={sparkSvg(series)} alt="steps done per day" height={36} />
      ) : (
        <Text key="spark" color="success">
          {sparkText(series)}
        </Text>
      )}
      {list.length === 0 ? <Text dimColor>No activity yet.</Text> : null}
      {list.map(day => {
        const steps = day.entries.filter(x => x.kind !== 'session' && x.kind !== 'agent')
        const sessions = day.entries.filter(x => x.kind === 'session').length
        const agents = day.entries.filter(x => x.kind === 'agent').length
        return (
          <Box key={`day-${day.day}`} flexDirection="column" marginTop={1}>
            {Row(
              els,
              `dh-${day.day}`,
              <Text bold>{day.label}</Text>,
              [day.done ? `✓ ${day.done}` : '', sessions ? `${sessions} sessions` : '', agents ? `${agents} agents` : '']
                .filter(Boolean)
                .join(' · '),
            )}
            {steps.slice(0, perDay).map((x, i) =>
              Row(
                els,
                `de-${day.day}-${i}`,
                Line(els, `de-line-${day.day}-${i}`, [
                  { text: `${KIND[x.kind]?.icon ?? '·'} `, color: KIND[x.kind]?.color },
                  { text: x.text, main: true, dim: x.kind === 'started' },
                ]),
                when(x.at, d.now, d.tz),
              ),
            )}
            {steps.length > perDay ? <Text dimColor>{`  … ${steps.length - perDay} more`}</Text> : null}
            {steps.length === 0 ? <Text dimColor>{`  ${sessions} sessions, no step moved`}</Text> : null}
          </Box>
        )
      })}
    </Box>
  )
}

/**
 * A track's actions, under its title once "⋯" is pressed. What closes or puts the track away closes the row;
 * moving it and its priority are pressed in turn, and its project is picked by name, so they keep the row open.
 */
function trackMenu(els: Els, d: PaneData, t: RoadmapTrack, finished: boolean, siblings?: RoadmapTrack[]) {
  const { Box, Text } = els
  const then = (act: () => void) => () => {
    act()
    d.onStartEdit('')
  }
  // One button per place the track can go: projects that hold tracks, this chat's own, and none. Empty
  // folders stay out of the way, and one press puts the track where its label says.
  const places: { key: string | null; name: string }[] = [
    ...(d.board.projects ?? [])
      .filter(p => p.tracks > 0 || p.archived > 0 || p.key === d.here)
      .map(p => ({ key: p.key as string | null, name: p.name })),
    { key: null, name: 'no project' },
  ].filter(p => p.key !== (t.project ?? null))
  const move = (dir: 'up' | 'down' | 'top', label: string) => {
    const rank = siblings && d.onTrackRank ? rankFor(siblings, t.name, dir) : undefined
    return rank === undefined
      ? null
      : Btn(els, d, { key: `t${dir}-${t.name}`, plain: true, onPress: () => d.onTrackRank?.(t.name, rank) }, label, <Text>{label}</Text>)
  }
  const prio = `Priority ${t.priority ?? '·'}`
  return (
    <Box key={`tmenu-row-${t.name}`} flexDirection="row" flexWrap="wrap" columnGap={2} marginLeft={2}>
      {!t.archived && !finished
        ? Btn(els, d, { key: `tdone-${t.name}`, plain: true, onPress: then(() => d.onTrackDone?.(t.name)) }, 'Done ✓', <Text><Text color="success">Done ✓</Text></Text>)
        : null}
      {!t.archived && !finished && !t.hold && d.onTrackHold && els.Input
        ? Btn(els, d, { key: `thold-${t.name}`, plain: true, onPress: () => d.onStartEdit(`hold:${t.name}`) }, 'On hold', <Text>On hold</Text>)
        : null}
      {!t.archived && !t.backlog
        ? Btn(els, d, { key: `tshelve-${t.name}`, plain: true, onPress: then(() => d.onTrackBacklog(t.name, true)) }, 'Backlog', <Text>Backlog</Text>)
        : null}
      {!t.archived && !finished
        ? Btn(els, d, { key: `tarchive-${t.name}`, plain: true, onPress: then(() => d.onArchive(t.name, true, false)) }, 'Abandon', <Text>Abandon</Text>)
        : null}
      {move('up', '↑ Up')}
      {move('down', '↓ Down')}
      {move('top', '⤒ Top')}
      {Btn(
        els,
        d,
        { key: `tprio-${t.name}`, plain: true, onPress: () => d.onTrackPriority(t.name, nextPriority(t.priority)) },
        prio,
        <Text>
          {'Priority '}
          {t.priority ? <Text bold color={PRIO_COLOR[t.priority]}>{t.priority}</Text> : <Text dimColor>·</Text>}
        </Text>,
      )}
      {d.onPlace && places.some(p => p.key !== null)
        ? places.map(p =>
            Btn(
              els,
              d,
              { key: `tplace-${t.name}-${p.key === null ? 'none' : p.name}`, plain: true, onPress: () => d.onPlace?.(t.name, p.key) },
              `⌂ ${p.name}`,
              <Text>{`⌂ ${p.name}`}</Text>,
            ),
          )
        : null}
      {Btn(els, d, { key: `tcopy-${t.name}`, plain: true, onPress: (press: any) => { d.onCopyText(t.title, press?.surface ?? 'desktop'); d.onStartEdit('') } }, 'Copy title', <Text>Copy title</Text>)}
    </Box>
  )
}

/** Putting a track on hold asks for one sentence: when to resume it. Without one it would be a second backlog. */
function holdInput(els: Els, d: PaneData, t: RoadmapTrack) {
  const { Box, Button, Input } = els
  return (
    <Box key={`hold-in-${t.name}`} flexDirection="row" gap={1} marginLeft={2}>
      <Box flexGrow={1} flexShrink={1} minWidth={0}>
        <Input
          key={`hold-input-${t.name}`}
          placeholder="Resume when…? One sentence, Enter to put it on hold"
          value=""
          autoFocus
          onSubmit={(value: string) => {
            if (value.trim()) d.onTrackHold?.(t.name, value.trim())
            d.onStartEdit('')
          }}
        />
      </Box>
      <Button key={`cancel-hold-${t.name}`} plain onPress={() => d.onStartEdit('')}>
        Cancel
      </Button>
    </Box>
  )
}

/**
 * Tracks on hold: planned and wanted, waiting on purpose until a condition. Focus shows each on one line
 * with its condition; Full shows the track itself.
 */
function holdView(els: Els, d: PaneData) {
  const { Box, Text } = els
  const held = d.board.tracks.filter(t => t.hold && !t.archived)
  if (held.length === 0) {
    return (
      <Box key="hold" flexDirection="column">
        <Text dimColor>No track is on hold. "⋯ → On hold" on a track waits for a condition you name; "▶ Resume" brings it back.</Text>
      </Box>
    )
  }
  return (
    <Box key="hold" flexDirection="column">
      <Text dimColor>Waiting on purpose until their condition: not offered to agents as next work until resumed.</Text>
      <Box flexDirection="column" marginTop={1}>
        {d.mode === 'full'
          ? held.map(t => trackCard(els, d, t))
          : held.map(t => (
              <Box key={`held-${t.name}`} flexDirection="row" gap={1}>
                <Box flexGrow={1} flexShrink={1} minWidth={0}>
                  {Line(els, `held-line-${t.name}`, [{ text: '⏸ ', color: 'warning' }, { text: t.title, bold: true }, { text: ` — resume when: ${t.hold}`, dim: true, main: true }])}
                </Box>
                {d.onTrackHold
                  ? Btn(els, d, { key: `tresume-${t.name}`, plain: true, onPress: () => d.onTrackHold?.(t.name, null) }, '▶ Resume', <Text><Text color="suggestion">▶ Resume</Text></Text>)
                  : null}
              </Box>
            ))}
      </Box>
    </Box>
  )
}

/** Closed tracks: done ones first, then those abandoned on the way. */
function doneView(els: Els, d: PaneData) {
  const { Box, Text } = els
  const closed = d.board.tracks.filter(t => t.archived && trackDone(t))
  const abandoned = d.board.tracks.filter(t => t.archived && !trackDone(t))
  if (closed.length === 0 && abandoned.length === 0) {
    return (
      <Box key="done" flexDirection="column">
        <Text dimColor>Nothing closed yet. A track whose steps are all done offers Close; "⋯ → Done ✓" closes one as done yourself.</Text>
      </Box>
    )
  }
  return (
    <Box key="done" flexDirection="column">
      {closed.length ? (
        <Box key="done-closed" flexDirection="column">
          <Text dimColor>Done and closed: every step done, skipped or moved, or declared done by you. ↺ Reopen brings one back.</Text>
          {closed.map(t => trackCard(els, d, t))}
        </Box>
      ) : null}
      {abandoned.length ? (
        <Box key="done-abandoned" flexDirection="column" marginTop={1}>
          <Text bold>Abandoned</Text>
          <Text dimColor>Started and dropped: hidden from the list, the status line and the agents. ↺ Resume brings one back.</Text>
          {abandoned.map(t => trackCard(els, d, t))}
        </Box>
      ) : null}
    </Box>
  )
}

/**
 * Where a backlog item can go: its own track first (back out of the backlog), then the project's other open
 * tracks. One press takes it: it becomes a step there, with its history — no arrow, nothing to confirm.
 */
function takePicker(els: Els, d: PaneData, t: RoadmapTrack, s: RoadmapStep) {
  const { Box, Text } = els
  const ref = `${t.name}/${s.id}`
  const open = d.board.tracks.filter(x => !x.archived && !x.backlog && (!t.project || !x.project || x.project === t.project))
  const targets = [...open.filter(x => x.name === t.name), ...open.filter(x => x.name !== t.name)]
  return (
    <Box key={`step-${ref}`} flexDirection="column">
      <Text dimColor wrap="truncate-end">{`Take ${s.id} ${s.title} into:`}</Text>
      <Box key={`take-row-${ref}`} flexDirection="row" flexWrap="wrap" columnGap={2} marginLeft={2}>
        {targets.map(x =>
          Btn(
            els,
            d,
            { key: `take-${ref}-${x.name}`, plain: true, onPress: () => { d.onTake?.(t.name, s.id, x.name); d.onStartEdit('') } },
            x.name === t.name ? `↺ ${x.name}` : `→ ${x.name}`,
            <Text><Text color="suggestion">{x.name === t.name ? `↺ ${x.name}` : `→ ${x.name}`}</Text></Text>,
          ),
        )}
        {targets.length === 0 ? <Text dimColor>No open track to take it into.</Text> : null}
        {Btn(els, d, { key: `take-cancel-${ref}`, plain: true, onPress: () => d.onStartEdit('') }, 'Cancel', <Text>Cancel</Text>)}
      </Box>
    </Box>
  )
}

/**
 * The project's backlog: one list, not one per track. Items by label (a topic, else the track they lie in),
 * each group folded until opened; a label picked above narrows the list to it. "→ Track" takes an item into a
 * track. A track set aside whole stays one group of its own, with its card (where it is restored).
 */
function backlogView(els: Els, d: PaneData) {
  const { Box, Text } = els
  const groups = byLabel(backlogItems(d.board))
  const count = groups.reduce((n, g) => n + g.items.length, 0)
  const wholes = d.board.tracks
    .filter(t => t.backlog && !t.archived && !t.hold)
    .map(t => ({ t, active: t.steps.filter(s => !s.backlog && (s.status === 'running' || s.status === 'awaiting' || s.status === 'failed' || (s.priority && (s.status === 'todo' || s.status === 'blocked')))).length }))
  if (count === 0 && wholes.length === 0) {
    return (
      <Box key="backlog" flexDirection="column">
        <Text dimColor>The backlog is empty. Hover a step and press "Backlog" to set it aside; "→ Track" takes it into a track again.</Text>
      </Box>
    )
  }
  const picked = d.blLabel && groups.some(g => g.label === d.blLabel) ? d.blLabel : ''
  const opened = d.blOpen ?? {}
  const keyOf = (label: string) => `#${label}`
  const shown = picked ? groups.filter(g => g.label === picked) : groups
  return (
    <Box key="backlog" flexDirection="column">
      <Text dimColor>One backlog for the project: set aside for later, not offered to agents until taken into a track.</Text>
      {groups.length > 1 ? (
        <Box key="bl-labels" flexDirection="row" flexWrap="wrap" columnGap={2} marginTop={1}>
          {Btn(els, d, { key: 'bl-label-all', plain: true, onPress: () => d.onBlLabel?.('') }, `All ${count}`, <Text><Text bold={!picked} dimColor={!!picked}>{`All ${count}`}</Text></Text>)}
          {groups.map(g =>
            Btn(
              els,
              d,
              { key: `bl-label-${g.label}`, plain: true, onPress: () => d.onBlLabel?.(picked === g.label ? '' : g.label) },
              `${g.label} ${g.items.length}`,
              <Text><Text bold={picked === g.label} color={picked === g.label ? 'suggestion' : undefined} dimColor={picked !== g.label}>{`${g.label} ${g.items.length}`}</Text></Text>,
            ),
          )}
        </Box>
      ) : null}
      {!picked ? (
        <Box key="bl-all" flexDirection="row" gap={2} marginTop={1}>
          {Btn(els, d, { key: 'bl-open-all', plain: true, onPress: () => d.onBlAll?.(Object.fromEntries([...shown.map(g => [keyOf(g.label), true]), ...wholes.map(w => [w.t.name, true])])) }, 'Open all', <Text><Text dimColor>Open all</Text></Text>)}
          {Btn(els, d, { key: 'bl-close-all', plain: true, onPress: () => d.onBlAll?.({}) }, 'Close all', <Text><Text dimColor>Close all</Text></Text>)}
        </Box>
      ) : null}
      {shown.map(g => {
        const open = picked !== '' || opened[keyOf(g.label)] === true
        const f = fitSteps(d, (x: { t: RoadmapTrack; s: RoadmapStep }) => `${x.t.name}/${x.s.id}`, g.items.map(i => ({ ...i, id: `${i.t.name}/${i.s.id}` })))
        return (
          <Box key={`bl-${keyOf(g.label)}`} flexDirection="column" marginTop={1}>
            <Box flexDirection="row" gap={1}>
              {Btn(
                els,
                d,
                { key: `bl-toggle-${keyOf(g.label)}`, plain: true, onPress: () => (picked ? d.onBlLabel?.('') : d.onBlOpen?.(keyOf(g.label), !open)) },
                `${open ? '▾' : '▸'} ${g.label}`,
                <Text><Text bold>{`${open ? '▾' : '▸'} ${g.label}`}</Text></Text>,
              )}
              <Text dimColor>{`${g.items.length}`}</Text>
            </Box>
            {open ? [...f.shown.map(i => stepRow(els, d, i.t, i.s)), moreLine(els, `more-bl-${keyOf(g.label)}`, f.hidden)] : null}
          </Box>
        )
      })}
      {!picked && wholes.length ? (
        <Box key="bl-wholes" flexDirection="column" marginTop={1}>
          <Text dimColor>Tracks set aside whole:</Text>
          {wholes.map(({ t, active }) => {
            const open = opened[t.name] === true
            return (
              <Box key={`bl-${t.name}`} flexDirection="column" marginTop={1}>
                <Box flexDirection="row" gap={1}>
                  {Btn(
                    els,
                    d,
                    { key: `bl-toggle-${t.name}`, plain: true, onPress: () => d.onBlOpen?.(t.name, !open) },
                    `${open ? '▾' : '▸'} ${t.title}`,
                    <Text><Text bold>{`${open ? '▾' : '▸'} ${t.title}`}</Text></Text>,
                  )}
                  <Text dimColor>{`${t.steps.filter(s => !movedAway(s)).length} · whole track set aside`}</Text>
                  {active ? <Text color="warning">{`· ${active} active, hidden from the list`}</Text> : null}
                </Box>
                {open ? trackCard(els, d, t) : null}
              </Box>
            )
          })}
        </Box>
      ) : null}
    </Box>
  )
}

/** What the notice says, and the command a chat runs to load the new code in place. */
export const RELOAD = '/reload-plugins'

/**
 * The engine refuses a drawing past 100,000 characters serialized (or 20,000 nodes) and leaves the pane
 * blank or frozen, its buttons dead. The pane is drawn, measured, and drawn tighter until it fits.
 */
export const PANE_BUDGET = 90_000

export function sizeOf(tree: unknown): number {
  try {
    return JSON.stringify(tree)?.length ?? 0
  } catch {
    return 0
  }
}

export function drawPaneFit(els: Els, d: PaneData): { tree: unknown; fit: number; size: number } {
  let last = { tree: undefined as unknown, fit: 0, size: 0 }
  for (const fit of [0, 1, 2, 3]) {
    const tree = drawPane(els, { ...d, fit })
    last = { tree, fit, size: sizeOf(tree) }
    if (last.size <= PANE_BUDGET) return last
  }
  return last
}

export function drawPane(els: Els, d: PaneData) {
  const { Box, Text } = els
  // A plugin cannot run a slash command itself: the notice names it and copies it for the person.
  const stale = d.outdated ? (
    <Box key="outdated" flexDirection="row" gap={1} marginBottom={1}>
      {Line(els, 'outdated-line', [
        { text: '↻ ', color: 'warning' },
        { text: `Updated — ${RELOAD}`, color: 'warning', main: true },
      ])}
      {Btn(
        els,
        d,
        { key: 'copy-reload', plain: true, onPress: (press: any) => d.onCopyText(RELOAD, press?.surface ?? 'desktop') },
        'Copy',
        <Text><Text dimColor>Copy</Text></Text>,
      )}
    </Box>
  ) : null
  const unsaved = d.stateError ? (
    <Text key="state-error" color="warning" wrap="wrap">
      {`The roadmap could not update this pane's state (${d.stateError.length > 160 ? `${d.stateError.slice(0, 159)}…` : d.stateError}). The tools still answer from the journal; what is shown may lag — /roadmap refresh draws it again.`}
    </Text>
  ) : null
  if (d.board.tracks.length === 0 && d.board.sessions.length === 0) {
    return (
      <Box flexDirection="column">
        {header(els, d)}
        {stale}
        {unsaved}
        <Text dimColor>No tracks yet. Ask Claude to lay one out, e.g. "add a roadmap track for the API work".</Text>
      </Box>
    )
  }
  return (
    <Box flexDirection="column">
      {header(els, d)}
      {stale}
      {unsaved}
      {d.fit ? (
        <Text key="fit-note" color="warning" wrap="truncate-end">
          {shapeOf(d) === 'days' && (stateOf(d) === 'tracks' || stateOf(d) === 'todo')
            ? 'Fewer days and lines are shown to fit the pane — ⧉ Copy days lists them all.'
            : d.fit >= 3
              ? 'Too much to draw at once: tracks are folded, open one at a time.'
              : 'Long lists are cut to fit the pane — the search finds any step.'}
        </Text>
      ) : null}
      {stateOf(d) === 'notes' ? null : thisChat(els, d)}
      {stateOf(d) === 'notes' ? null : needsYou(els, d)}
      {stateOf(d) === 'notes'
        ? notesView(els, d)
        : stateOf(d) === 'hold'
        ? holdView(els, d)
        : stateOf(d) === 'backlog'
        ? backlogView(els, d)
        : stateOf(d) === 'done'
          ? doneView(els, d)
          : shapeOf(d) === 'days'
            ? daysView(els, d)
            : shapeOf(d) === 'chains'
              ? chainsView(els, d)
              : tracksView(els, d)}
      {stateOf(d) === 'tracks' || stateOf(d) === 'todo' ? liveSection(els, d) : null}
    </Box>
  )
}

/** One line above the prompt: the tracks at a glance and the pane's toggle. */
export function drawBand(
  els: Els,
  d: { board: RoadmapBoard; isOpen: boolean; cols: number; onToggle: () => void; focus?: string; outdated?: boolean },
) {
  const { Box, Text, Button } = els
  const needs = attention(d.board)
  const [ft, ...fid] = (d.focus ?? '').split('/')
  const held = d.focus ? d.board.tracks.find(t => t.name === ft)?.steps.find(s => s.id === fid.join('/')) : undefined
  const tracks = d.board.tracks
    .filter(t => !setAside(t))
    .map(t => {
      const { done, total } = progress(t)
      return `${t.name} ${total ? Math.round((done / total) * 100) : 0}%`
    })
    .join(' · ')
  return (
    <Box flexDirection="row" gap={1}>
      <Button key="band-toggle" plain variant="primary" onPress={() => d.onToggle()}>
        {d.isOpen ? '▾ Roadmap' : '▸ Roadmap'}
      </Button>
      <Box flexGrow={1} flexShrink={1} minWidth={0}>
        {held ? (
          Line(els, 'band-line', [
            { text: 'this chat ', color: 'warning' },
            { text: `${ICONS[held.status]} `, color: COLOR[held.status] },
            { text: `${d.focus}  ${held.title}`, main: true },
          ])
        ) : (
          <Text dimColor wrap="truncate-end">
            {tracks || 'no tracks yet'}
          </Text>
        )}
      </Box>
      {needs.awaiting.length ? <Text color="permission">{`◆ ${needs.awaiting.length}`}</Text> : null}
      {d.outdated ? <Text color="warning">{`↻ ${RELOAD}`}</Text> : null}
    </Box>
  )
}
