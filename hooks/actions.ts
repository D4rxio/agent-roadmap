// The roadmap's actions, once: what laying out a plan, marking, finishing, reading a step or the
// status means. Pure — no file, no engine: each action takes the journal as it stands and the input,
// and returns the events to append, the text to answer with and what the caller should do next (the
// step this chat now holds, a toast). The Claude Code tools (register.tsx) and the CLI (cli/roadmap.mjs)
// are thin layers that read, call one of these and write what it returns, so both behave the same.

import type { RoadmapEvent, RoadmapFinding, RoadmapLive, RoadmapPriority, RoadmapReviewPolicy, RoadmapStatus } from '../types'
import {
  BLOCKING_RULE,
  ENTRY_MAX,
  STATE_MAX,
  heldNotes,
  notesText,
  blocking,
  forProject,
  workingIn,
  policyOf,
  FOLLOW_UPS,
  PRIORITIES,
  STATUSES,
  brief,
  findCycle,
  family,
  fold,
  nextId,
  policyShort,
  policyText,
  qualifies,
  stricter,
  declaredShort,
  parseRef,
  resolveRef,
  slug,
  summary,
} from './model.ts'

export type ActionContext = {
  events: RoadmapEvent[]
  lives: RoadmapLive[]
  now: number
  /** The writer's session id. */
  session: string
  /** Who writes: `claude`, `codex`, … (an agent; the person's own words come from the pane). */
  actor: string
  /** The track this chat last worked in, for a bare step id. */
  track?: string
  /** The step this chat holds, if any. */
  focus?: string
  /** How `actor` was established (see the review event's `via`). */
  via?: string
  /** Which front end writes: the mod's own tools, or the shared CLI. */
  channel?: 'tool' | 'cli'
  /** The project the writer works in (its main repository's folder): plans record it, status scopes to it. */
  project?: string
  /** What this machine offers for a review by another model, e.g. Codex installed beside Claude. */
  hints?: { codexInstalled?: boolean; cli?: string }
  /** Minutes east of UTC, for the times shown. */
  tz?: number
}

export type ActionResult = {
  /** False when the input was refused; nothing is to be written then. */
  ok: boolean
  text: string
  /** Events to append, in order. */
  emit: RoadmapEvent[]
  /** The step this chat now holds (`<track>/<id>`), when the action takes hold of one. */
  focus?: string
  /** The track this chat now works in. */
  track?: string
  toast?: string
}

const refused = (text: string): ActionResult => ({ ok: false, text, emit: [] })

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined)

/** A yes/no from a tool (a boolean) or the CLI (the word), else undefined. */
const flag = (v: unknown): boolean | undefined => (v === true || v === 'true' ? true : v === false || v === 'false' ? false : undefined)

function unknownStep(ctx: ActionContext, step: unknown): ActionResult {
  return refused(`No step "${String(step)}". Known:\n${summary(fold(ctx.events, [], ctx.now), { open: 50 })}`)
}

/**
 * A step meant to be worked on in a track the person set aside (or archived) shows only under Backlog:
 * say so, so the agent tells the person instead of assuming it is in view. Only the person brings a track back.
 */
function hiddenNote(ctx: ActionContext, extra: RoadmapEvent[], track: string, id: string): string {
  const board = fold([...ctx.events, ...extra], [], ctx.now)
  const t = board.tracks.find(x => x.name === track)
  const s = t?.steps.find(x => x.id === id)
  if (!t || !s || s.backlog || !(t.backlog || t.archived || t.hold)) return ''
  if (t.hold && !t.archived) {
    return (
      `\nNote: track ${track} is on hold until: ${t.hold}. Its steps are not to be worked on unless the person asks; ` +
      `${track}/${id} shows only under On hold until the person resumes the track (in the Roadmap pane). If it should be worked on now, tell them.`
    )
  }
  return (
    `\nNote: track ${track} is ${t.archived ? 'archived' : 'set aside in the backlog'}, so ${track}/${id} does not show in Tracks or ` +
    `Chains — only under ${t.archived ? 'the archive' : 'Backlog'} — until the person brings the track back (in the Roadmap pane). ` +
    `If it should be worked on now, tell them.`
  )
}

/** The step as it stands once `extra` events are applied. */
function after(ctx: ActionContext, extra: RoadmapEvent[], track: string, id: string) {
  return fold([...ctx.events, ...extra], [], ctx.now).tracks.find(t => t.name === track)?.steps.find(s => s.id === id)
}

const INDEPENDENCE = ['any', 'other-session', 'cross-model'] as const

/** A review policy from tool input, or an error saying what is wrong with it. */
export function readPolicy(raw: unknown): { policy?: RoadmapReviewPolicy; error?: string } {
  if (raw === undefined || raw === null) return {}
  if (typeof raw !== 'object') return { error: 'review must be an object: { required, independence, mode }' }
  const r = raw as Record<string, unknown>
  if (r.required !== true && r.required !== false && r.required !== 'true' && r.required !== 'false') {
    return { error: 'review.required must be true or false — say it explicitly; { "required": false } opts out on purpose' }
  }
  const required = r.required === true || r.required === 'true'
  const independence = r.independence === undefined ? (required ? 'cross-model' : 'any') : r.independence
  if (!INDEPENDENCE.includes(independence as never)) {
    return { error: `review.independence is one of ${INDEPENDENCE.join(', ')}` }
  }
  const mode = r.mode === undefined ? undefined : r.mode
  if (mode !== undefined && mode !== 'standard' && mode !== 'adversarial') return { error: 'review.mode is standard or adversarial' }
  // Written in the one normal form the fold reads (policyOf), so the journal never holds a half-said policy.
  return { policy: policyOf({ required, independence, mode }) }
}

/**
 * Why moving `<track>/<id>` onto `to` cannot stand right now, or undefined when it can: the target must
 * exist, not be the step itself, and not lead back to it through moves already confirmed. The pane runs
 * this again when the person confirms, since the journal may have changed since the proposal.
 */
export function checkMove(events: RoadmapEvent[], now: number, track: string, id: string, to: string): string | undefined {
  const board = fold(events, [], now)
  const [tt, ti] = [to.split('/')[0] ?? '', to.split('/').slice(1).join('/')]
  if (!board.tracks.find(t => t.name === tt)?.steps.some(x => x.id === ti)) return `${to} does not exist`
  if (to === `${track}/${id}`) return 'a step cannot be moved onto itself'
  const confirmed: RoadmapEvent = { kind: 'step', at: now + 1, session: 'check', track, id, status: 'moved', movedTo: to, origin: 'person' }
  const would = fold([...events, confirmed], [], now).tracks.find(t => t.name === track)?.steps.find(x => x.id === id)
  if (!would?.movedFinal) return `${to} leads back to ${track}/${id} through earlier moves, so the obligation would end nowhere`
  return undefined
}

/** What an agent is told about a step that waits: for a review its policy requires, or for the person. */
function waiting(
  s: { reviewPending?: boolean; reviewState?: string; passedReview?: { actor: string }; review?: { independence?: string }; implementer?: { actor: string } } | undefined,
): string {
  if (s?.reviewState === 'reviewed' && !s.reviewPending) {
    return `reviewed by ${s.passedReview?.actor ?? 'another model'}; awaiting the person's confirmation (a cross-model review is confirmed by the person)`
  }
  if (s?.reviewPending) {
    const who = s.review?.independence === 'cross-model' ? `a cross-model review (the reviewer must not be ${family(s.implementer?.actor)})` : 'an independent review'
    return s.reviewState === 'failed'
      ? `waits for ${who}: the last one failed — its findings go to the person, who decides what is fixed — a failed review alone does not authorize fixes, more scope or changes to the track`
      : `waits for ${who} before it counts as done — have it reviewed and recorded with roadmap review`
  }
  return "awaiting the person's confirmation (checkpoint or reopened after failure)"
}

/** Where the person finds a step that waits for them when its track is closed: nowhere but Needs you. */
function closedNote(ctx: ActionContext, extra: RoadmapEvent[], track: string, id: string): string {
  const t = fold([...ctx.events, ...extra], [], ctx.now).tracks.find(x => x.name === track)
  if (!t?.archived || t.steps.find(s => s.id === id)?.status !== 'awaiting') return ''
  return ` Track ${track} is closed: the person sees this step under Needs you in the Roadmap pane, not among the open tracks; the track stays closed.`
}

/** One proposal as the pane showed it to the person. */
export type ShownProposal = { id: string; to?: string; reason?: string }

/**
 * The person confirms a track's proposed moves, or its proposed skips, together. Covers exactly what the pane
 * showed: one answered or changed since, or a move that an earlier one in the group turned into a loop,
 * is left as it is and counted in `left`.
 */
export function confirmProposals(
  ctx: Pick<ActionContext, 'events' | 'now' | 'session'>,
  track: string,
  kind: 'moved' | 'skipped',
  shown: ShownProposal[],
): { emit: RoadmapEvent[]; left: string[] } {
  const emit: RoadmapEvent[] = []
  const left: string[] = []
  for (const p of shown) {
    const s = fold([...ctx.events, ...emit], [], ctx.now).tracks.find(t => t.name === track)?.steps.find(x => x.id === p.id)
    const same =
      s?.status === 'awaiting' && s.proposed === kind && !s.moveProblem &&
      (kind === 'moved' ? s.movedTo === p.to && s.moveReason === p.reason : s.skipReason === p.reason)
    if (!same) {
      left.push(p.id)
      continue
    }
    emit.push({
      kind: 'step', at: ctx.now, session: ctx.session, track, id: p.id, status: kind,
      ...(kind === 'moved' ? { movedTo: p.to } : {}), reason: p.reason, origin: 'person', actor: 'person',
    })
  }
  return { emit, left }
}

/** Lay out (or re-lay) one track. Refuses a layout whose dependencies close a loop. */
export function planAction(ctx: ActionContext, input: Record<string, unknown>): ActionResult {
  const track = slug(String(input.track ?? ''))
  if (!track) return refused('A track name is required (e.g. "api").')
  const raw = Array.isArray(input.phases) ? (input.phases as { name?: unknown; steps?: unknown }[]) : []
  const ids = new Set<string>()
  const phases = raw.map(p => ({
    name: String(p.name ?? ''),
    steps: (Array.isArray(p.steps) ? (p.steps as Record<string, unknown>[]) : [])
      .map(s => {
        const deps = s.blocked_by ?? s.blockedBy
        return {
          id: String(s.id ?? '').trim(),
          title: String(s.title ?? s.id ?? ''),
          checkpoint: s.checkpoint === true ? true : undefined,
          blockedBy: Array.isArray(deps) && deps.length ? deps.map(String) : undefined,
          why: text(s.why),
          scope: text(s.scope),
          doneWhen: text(s.done_when ?? s.doneWhen),
          review: readPolicy(s.review).policy,
          reviewError: readPolicy(s.review).error,
        }
      })
      .filter(s => s.id && !ids.has(s.id) && ids.add(s.id)),
  }))
  const bad = phases.flatMap(p => p.steps.filter(s => s.reviewError).map(s => `${s.id}: ${s.reviewError}`))
  const trackPolicy = readPolicy(input.review)
  if (trackPolicy.error) bad.push(`track: ${trackPolicy.error}`)
  if (bad.length) return refused(`Not laid out: ${bad.join('; ')}.`)
  // Steps new to this track must say how their work is reviewed — on the step, or as the track's
  // default (this plan's or an earlier one's). Steps that already exist may go without.
  const before = fold(ctx.events, [], ctx.now).tracks.find(t => t.name === track)
  const existing = new Set(before?.steps.map(s => s.id) ?? [])
  const fallback = trackPolicy.policy ?? before?.review
  const unruled = phases.flatMap(p => p.steps.filter(s => !existing.has(s.id) && !s.review && !fallback).map(s => s.id))
  if (unruled.length) {
    return refused(
      `Not laid out: new steps need a review policy (${unruled.join(', ')}). Give \`review\` on each new step or on the track: ` +
        '{ "required": true, "independence": "cross-model", "mode": "adversarial" } — independence is any, ' +
        'other-session or cross-model (a different model family from the implementer). { "required": false } opts out on purpose.',
    )
  }
  const planned: RoadmapEvent = {
    kind: 'plan',
    at: ctx.now,
    session: ctx.session,
    track,
    title: input.title === undefined ? undefined : String(input.title),
    phases: phases.map(p => ({ name: p.name, steps: p.steps.map(({ reviewError: _e, ...step }) => step) })),
    review: trackPolicy.policy,
    actor: ctx.actor,
    project: ctx.project,
  }
  const would = fold([...ctx.events, planned], [], ctx.now)
  const loop = findCycle(would.tracks)
  if (loop) {
    return refused(
      `Not laid out: blocked_by closes a loop, so none of these could ever start: ${loop.join(' → ')}. Break one link and lay the track out again.`,
    )
  }
  const known = new Set(would.tracks.flatMap(t => t.steps.map(x => `${t.name}/${x.id}`)))
  const dangling = [
    ...new Set(would.tracks.find(t => t.name === track)?.steps.flatMap(x => x.blockedBy.filter(r => !known.has(r))) ?? []),
  ]
  const laidOut = would.tracks.find(t => t.name === track)
  const kept = phases.flatMap(p =>
    p.steps.filter(s => s.review && JSON.stringify(laidOut?.steps.find(x => x.id === s.id)?.review) !== JSON.stringify(s.review)).map(s => s.id),
  )
  const keptTrack = trackPolicy.policy && JSON.stringify(laidOut?.review) !== JSON.stringify(trackPolicy.policy)
  const warn =
    (dangling.length ? ` Note: blocked_by names steps that do not exist (yet): ${dangling.join(', ')}.` : '') +
    (kept.length || keptTrack
      ? ` Kept the stricter review policy already in force for ${[...(keptTrack ? ['the track'] : []), ...kept].join(', ')}: a plan can raise a policy, not lower it (the person may still confirm a step without review in the pane).`
      : '')
  return {
    ok: true,
    text: `Track "${track}" laid out: ${phases.length} phases, ${ids.size} steps.${warn}`,
    emit: [planned],
    track,
  }
}

/** `blocked_by` as tools and the CLI give it: a list, or one string of refs split by commas or spaces. */
function refList(raw: unknown): string[] | undefined {
  if (raw === undefined || raw === null) return undefined
  const all = Array.isArray(raw) ? raw.map(String) : String(raw).split(/[\s,]+/)
  return all.map(r => r.trim()).filter(r => r && r !== 'none')
}

/** A brief's text field: absent stays absent, an empty string clears it. */
const field = (v: unknown): string | undefined => (typeof v === 'string' ? v.trim() : undefined)

/** Why the board with `extra` applied cannot stand (a loop), and the refs it names that do not exist. */
function checkLinks(ctx: ActionContext, extra: RoadmapEvent[], track: string, id: string): { loop?: string; note: string } {
  const would = fold([...ctx.events, ...extra], [], ctx.now)
  const loop = findCycle(would.tracks)
  if (loop) return { loop: loop.join(' → '), note: '' }
  const known = new Set(would.tracks.flatMap(t => t.steps.map(x => `${t.name}/${x.id}`)))
  const step = would.tracks.find(t => t.name === track)?.steps.find(x => x.id === id)
  const dangling = (step?.blockedBy ?? []).filter(r => !known.has(r))
  return { note: dangling.length ? ` Note: blocked_by names steps that do not exist (yet): ${dangling.join(', ')}.` : '' }
}

/**
 * One step into a track that exists, and nothing else in it changes: no re-laying the whole track to
 * record one finding. A later plan that leaves the step out keeps it, as with the person's own items.
 */
export function addAction(ctx: ActionContext, input: Record<string, unknown>): ActionResult {
  const name = slug(String(input.track ?? ''))
  const now = fold(ctx.events, [], ctx.now)
  const t = now.tracks.find(x => x.name === name)
  if (!t) return refused(`No track "${name}". add puts a step into a track that exists; lay out a new track with plan.`)
  const title = text(input.title)
  if (!title) return refused('A step needs a title.')
  const given = text(input.id)
  if (given && !/^[\w.-]+$/.test(given)) return refused(`A step id is letters, digits, ".", "-" or "_" (got "${given}").`)
  if (given && t.steps.some(x => x.id === given)) return refused(`${name}/${given} exists already: pick another id, or change that step with edit.`)
  const id = given ?? nextId(t, ctx.events, 'n')
  const policy = readPolicy(input.review)
  if (policy.error) return refused(`Not added: ${policy.error}.`)
  if (!policy.policy && !t.review) {
    return refused(
      `Not added: ${name} has no default review policy, so the step needs its own \`review\`: ` +
        '{ "required": true, "independence": "cross-model", "mode": "adversarial" } — independence is any, ' +
        'other-session or cross-model. { "required": false } opts out on purpose.',
    )
  }
  const priority =
    input.priority === undefined || input.priority === 'none' ? undefined : PRIORITIES.includes(input.priority as RoadmapPriority) ? (input.priority as RoadmapPriority) : null
  if (priority === null) return refused('priority is P0, P1, P2 or P3.')
  const backlog = input.backlog === true || input.backlog === 'true' ? true : undefined
  const label = text(input.label)
  if (label && !backlog) return refused('A label is for an item of the backlog: pass backlog too, or leave the label out.')
  const phase = text(input.phase) ?? t.phases[t.phases.length - 1]?.name ?? FOLLOW_UPS
  const added: RoadmapEvent = {
    kind: 'add',
    at: ctx.now,
    session: ctx.session,
    track: name,
    id,
    title,
    phase,
    checkpoint: input.checkpoint === true || input.checkpoint === 'true' ? true : undefined,
    blockedBy: refList(input.blocked_by ?? input.blockedBy),
    why: text(input.why),
    scope: text(input.scope),
    doneWhen: text(input.done_when ?? input.doneWhen),
    review: policy.policy,
    origin: 'agent',
  }
  const emit: RoadmapEvent[] = [added]
  if (priority || backlog) emit.push({ kind: 'triage', at: ctx.now + 1, session: ctx.session, track: name, id, priority, backlog, label, origin: 'agent' })
  const links = checkLinks(ctx, emit, name, id)
  if (links.loop) return refused(`Not added: blocked_by closes a loop, so none of these could ever start: ${links.loop}.`)
  const isNew = !t.phases.some(p => p.name === phase)
  return {
    ok: true,
    text: `Added ${name}/${id} "${title}" to ${isNew ? 'a new phase' : 'phase'} "${phase}"${backlog ? `, in the project's backlog under ${label ?? name}` : ''}.${links.note}${hiddenNote(ctx, emit, name, id)}`,
    emit,
    track: name,
  }
}

/**
 * Changes one step's title or brief — why, scope, done when, what it waits on — and nothing else: no
 * re-laying the track to correct one line. Each field the latest word wins, a later plan's included.
 */
export function editAction(ctx: ActionContext, input: Record<string, unknown>): ActionResult {
  const now = fold(ctx.events, [], ctx.now)
  const ref = resolveRef(now, String(input.step ?? ''), ctx.track)
  const step = ref && now.tracks.find(t => t.name === ref.track)?.steps.find(s => s.id === ref.id)
  if (!ref || !step) return unknownStep(ctx, input.step)
  const change = {
    title: text(input.title),
    why: field(input.why),
    scope: field(input.scope),
    doneWhen: field(input.done_when ?? input.doneWhen),
    blockedBy: refList(input.blocked_by ?? input.blockedBy),
  }
  // An agent may raise a step's review policy, never lower it: lowering is the person's call, in the pane,
  // where it is recorded and shown as such. A policy the person set is theirs alone.
  const { policy, error } = readPolicy(input.review)
  if (error) return refused(error)
  if (policy) {
    if (step.reviewSetBy === 'you') {
      return refused(`${ref.track}/${ref.id}'s review policy (${policyShort(step.review)}) was set by the person: only they change it, in the Roadmap pane (⋯ → Review). Ask them, with your reason.`)
    }
    const raised = stricter(policy, step.review)
    if (JSON.stringify(raised) !== JSON.stringify(policy)) {
      return refused(
        `Not changed: that would lower ${ref.track}/${ref.id}'s review (${policyShort(step.review)} → ${policyShort(policy)}). Only the person lowers a review policy, in the Roadmap pane (⋯ → Review), where it is recorded as lowered. Ask them, with your reason; you may only raise it here.`,
      )
    }
  }
  const all = { ...change, review: policy }
  const named = (Object.keys(all) as (keyof typeof all)[]).filter(k => all[k] !== undefined)
  if (!named.length) return refused('Give what changes: title, why, scope, done_when, blocked_by (an empty list, or "none", clears it) or review (raise only).')
  const edited: RoadmapEvent = { kind: 'edit', at: ctx.now, session: ctx.session, track: ref.track, id: ref.id, ...all, origin: 'agent' }
  const links = checkLinks(ctx, [edited], ref.track, ref.id)
  if (links.loop) return refused(`Not changed: blocked_by closes a loop, so none of these could ever start: ${links.loop}.`)
  const label = { title: 'title', why: 'why', scope: 'scope', doneWhen: 'done when', blockedBy: 'waits on', review: `review (${policyShort(after(ctx, [edited], ref.track, ref.id)?.review)})` }
  return {
    ok: true,
    text: `${ref.track}/${ref.id}: changed ${named.map(k => label[k]).join(', ')}.${links.note}`,
    emit: [edited],
    track: ref.track,
  }
}

/** Report a status, or propose a priority / backlog, for a step or (`<track>/*`) a whole track. */
export function markAction(ctx: ActionContext, input: Record<string, unknown>): ActionResult {
  // An order of tracks is only proposed: the person accepts it (or not) in the pane.
  if (input.order !== undefined) {
    const raw = Array.isArray(input.order) ? input.order : String(input.order).split(',')
    const names = [...new Set(raw.map(x => slug(String(x).trim().replace(/^#/, '').replace(/\/\*?$/, ''))).filter(Boolean))]
    const open = new Set(fold(ctx.events, [], ctx.now).tracks.filter(t => !t.archived).map(t => t.name))
    const unknown = names.filter(n => !open.has(n))
    if (unknown.length) return refused(`No open track named ${unknown.join(', ')}. An order names tracks that stand open, first first.`)
    if (names.length < 2) return refused('An order names two tracks at least, first first.')
    const ev: RoadmapEvent = { kind: 'triage', at: ctx.now, session: ctx.session, track: '*', order: names, origin: 'agent' }
    return {
      ok: true,
      text: `Proposed an order for ${names.length} tracks: ${names.join(' → ')}. It waits for the person (Needs you → Accept); until then nothing moves, and their own order always stands.`,
      emit: [ev],
    }
  }
  const status =
    STATUSES.includes(input.status as RoadmapStatus) && input.status !== 'awaiting' ? (input.status as RoadmapStatus) : undefined
  const priority =
    input.priority === 'none'
      ? null
      : PRIORITIES.includes(input.priority as RoadmapPriority)
        ? (input.priority as RoadmapPriority)
        : undefined
  const backlog =
    typeof input.backlog === 'boolean' ? input.backlog : input.backlog === 'true' ? true : input.backlog === 'false' ? false : undefined
  // On hold, for a whole track: one sentence saying when to resume it; "none" (or false, or empty) proposes resuming it.
  const hold =
    input.hold === undefined || input.hold === null
      ? undefined
      : input.hold === false || ['', 'none', 'false'].includes(String(input.hold).trim().toLowerCase())
        ? null
        : String(input.hold).trim()
  if (input.status !== undefined && !status) {
    return refused(`Unknown status; use one of ${STATUSES.filter(s => s !== 'awaiting').join(', ')}.`)
  }
  const evidence = text(input.evidence)
  const note = text(input.note)
  // A backlog item's label, a topic; "none" (or empty) gives it back the name of its track.
  const label =
    input.label === undefined || input.label === null
      ? undefined
      : ['', 'none'].includes(String(input.label).trim().toLowerCase())
        ? null
        : String(input.label).trim()
  if (!status && priority === undefined && backlog === undefined && hold === undefined && label === undefined && !evidence && !note) {
    return refused('Give a status, a priority (P0…P3 or none), backlog (true/false), a label (a backlog item), hold (a whole track), or evidence / a note to add to the step\'s history.')
  }
  const reason = text(input.reason)
  if (status === 'skipped' && !reason) {
    return refused('A skip needs a reason: why will this step not be done? Pass `reason`.')
  }
  const now = fold(ctx.events, [], ctx.now)
  const whole = String(input.step ?? '').match(/^#?([\w.-]+)\/\*$/)
  if (whole) {
    const name = slug(whole[1] ?? '')
    if (!now.tracks.some(t => t.name === name)) return refused(`No track "${name}".`)
    if (status) return refused('A whole track takes a priority, backlog or hold, not a status.')
    if (priority === undefined && backlog === undefined && hold === undefined) return refused('Evidence and notes go on a step, not a whole track.')
    const ev: RoadmapEvent = { kind: 'triage', at: ctx.now, session: ctx.session, track: name, priority, backlog, hold, origin: 'agent' }
    const t = fold([...ctx.events, ev], [], ctx.now).tracks.find(x => x.name === name)
    const kept = t?.triagedBy === 'you' ? " (the person's own choice stands)" : ''
    const where = t?.hold ? `on hold until: ${t.hold}` : t?.backlog ? 'in backlog' : 'active'
    return { ok: true, text: `${name}: priority ${t?.priority ?? 'none'}, ${where}${kept}.`, emit: [ev] }
  }
  const ref = resolveRef(now, String(input.step ?? ''), ctx.track)
  if (!ref || !now.tracks.find(t => t.name === ref.track)?.steps.some(s => s.id === ref.id)) return unknownStep(ctx, input.step)
  const ref2 = `${ref.track}/${ref.id}`
  // Running means "I am working on this step's implementation". On work already reported done and waiting
  // (for its review, or the person), it reopens that work: the report no longer counts and the writer
  // becomes its implementer. A reviewer reaching for "running" would undo what it came to review — so it
  // takes an explicit reopen.
  const current = now.tracks.find(t => t.name === ref.track)?.steps.find(s => s.id === ref.id)
  const reopen = input.reopen === true || input.reopen === 'true'
  if (status === 'running' && current?.status === 'awaiting' && current.reportedAt !== undefined && !reopen) {
    return refused(
      `${ref2} is reported done and waits for ${current.reviewPending || current.reviewState === 'reviewed' ? 'its review' : "the person's confirmation"}. ` +
        (current.review?.required
          ? `Reviewing it? Do not mark it running — record your verdict with roadmap review ${ref2} (\`--start\` first shows you are on it). `
          : '') +
        'Marking it running reopens the work: the report stops counting and you become its implementer. If that is what you mean, pass reopen.',
    )
  }
  // A move hands the obligation to a step that exists, is not this one, and does not lead back here.
  let movedTo: string | undefined
  if (status === 'moved') {
    if (!reason) return refused('A move needs a reason: why does this obligation now belong to another step? Pass `reason`.')
    const target = parseRef(String(input.to ?? ''), now.tracks, ref.track)
    if (!input.to || !target || !now.tracks.find(t => t.name === target.track)?.steps.some(x => x.id === target.id)) {
      return refused(`A move needs \`to\`: the step that now carries this obligation ("<track>/<id>", or "<id>" in ${ref.track}), and it must exist.`)
    }
    movedTo = `${target.track}/${target.id}`
    const problem = checkMove(ctx.events, ctx.now, ref.track, ref.id, movedTo)
    if (problem) return refused(`Not moved: ${problem}.`)
  }
  const emit: RoadmapEvent[] = []
  if (label !== undefined && status) return refused('A label goes on its own, not with a status.')
  if (priority !== undefined || backlog !== undefined || label !== undefined) {
    emit.push({ kind: 'triage', at: ctx.now, session: ctx.session, track: ref.track, id: ref.id, priority, backlog, label, origin: 'agent' })
  }
  if (hold !== undefined) return refused('`hold` is for a whole track: pass step "<track>/*" with one sentence saying when to resume it.')
  if (!status) {
    // Evidence or a note alone joins the step's history and changes nothing else: not its status, not
    // whether its review counts (a pass counts for work reported done before it, and this reports none).
    if (evidence || note) emit.push({ kind: 'note', at: ctx.now + 1, session: ctx.session, track: ref.track, id: ref.id, evidence, note, origin: 'agent', actor: ctx.actor })
    const s = after(ctx, emit, ref.track, ref.id)
    const kept = s?.triagedBy === 'you' ? " (the person's own choice stands)" : ''
    const added = evidence || note ? `${ref2}: ${evidence && note ? 'evidence and a note' : evidence ? 'evidence' : 'a note'} added to its history (${s?.history?.length ?? 1} entr${(s?.history?.length ?? 1) === 1 ? 'y' : 'ies'}); status ${s?.status ?? 'todo'} and its review are unchanged.` : ''
    const triaged =
      priority !== undefined || backlog !== undefined || label !== undefined
        ? `${ref2}: priority ${s?.priority ?? 'none'}, ${s?.backlog ? `in the project's backlog under ${s.label ?? ref.track}` : 'active'}${kept}.`
        : ''
    return {
      ok: true,
      text: [added, triaged].filter(Boolean).join('\n') + (backlog === false || priority ? hiddenNote(ctx, emit, ref.track, ref.id) : ''),
      emit,
      track: ref.track,
    }
  }
  emit.push({
    kind: 'step',
    at: ctx.now + 1,
    session: ctx.session,
    track: ref.track,
    id: ref.id,
    status,
    note,
    evidence,
    reason,
    movedTo,
    origin: 'agent',
    actor: ctx.actor,
  })
  const s = after(ctx, emit, ref.track, ref.id)
  const said =
    s?.status === 'awaiting' && s.proposed === 'skipped'
      ? `${ref2} → skip proposed; the person confirms or rejects it in the Roadmap pane.`
      : s?.status === 'awaiting' && s.proposed === 'moved'
        ? `${ref2} → move to ${movedTo} proposed; the person confirms or rejects it in the Roadmap pane. Once confirmed, ${movedTo} carries this obligation: its dependents wait on ${movedTo}, and its review policy applies there.`
      : s?.status === 'awaiting'
        ? `${ref2} → ${waiting(s)}.`
        : `${ref2} → ${s?.status ?? status}.`
  return {
    ok: true,
    text: said + closedNote(ctx, emit, ref.track, ref.id) + (status === 'running' ? hiddenNote(ctx, emit, ref.track, ref.id) : ''),
    emit,
    track: ref.track,
    focus: status === 'running' ? ref2 : undefined,
    toast: s?.status === 'done' ? `✓ ${ref2}` : s?.status === 'awaiting' && !s.reviewPending ? `◆ ${ref2} awaits your confirmation` : s?.reviewPending ? `⚖ ${ref2} waits for a review` : undefined,
  }
}

/**
 * Takes a step — a backlog item, usually — into a track: one action, nothing to confirm, no arrow left. Into
 * its own track it is simply brought back; into another it becomes a step there (`add` + `take`), keeping its
 * brief, history, notes, reviews and priority. The old ref still leads to it; what waited on it waits on it there.
 */
export function takeAction(ctx: ActionContext, input: Record<string, unknown>, origin: 'agent' | 'person' = 'agent'): ActionResult {
  const now = fold(ctx.events, [], ctx.now)
  const ref = resolveRef(now, String(input.step ?? ''), ctx.track)
  const t = ref && now.tracks.find(x => x.name === ref.track)
  const s = t?.steps.find(x => x.id === ref!.id)
  if (!ref || !t || !s) return unknownStep(ctx, input.step)
  const ref2 = `${ref.track}/${ref.id}`
  const name = slug(String(input.to ?? '').replace(/^#/, '').replace(/\/\*?$/, ''))
  const into = now.tracks.find(x => x.name === name)
  if (!name || !into) return refused(`take needs \`to\`: a track that exists (got "${String(input.to ?? '')}").`)
  if (into.archived) return refused(`${name} is closed; take ${ref2} into an open track.`)
  if (s.status === 'done' || s.status === 'skipped' || s.status === 'moved') return refused(`${ref2} is ${s.status}: there is nothing left to take into a track.`)
  if (into.name === t.name) {
    if (!s.backlog) return refused(`${ref2} is already a step of ${name}, not in the backlog.`)
    const emit: RoadmapEvent[] = [{ kind: 'triage', at: ctx.now, session: ctx.session, track: t.name, id: s.id, backlog: false, origin }]
    const back = after(ctx, emit, t.name, s.id)
    if (back?.backlog) return refused(`${ref2} stays in the backlog: the person set it aside, and only they bring it back.`)
    return { ok: true, text: `${ref2} "${s.title}" is back in ${name}, out of the backlog.${hiddenNote(ctx, emit, t.name, s.id)}`, emit, track: name, toast: `↺ ${ref2} back in ${name}` }
  }
  // Its own id where the track has room for it, else a new one.
  const used = new Set([...into.steps.map(x => x.id), ...ctx.events.filter(e => e.kind === 'add' && e.track === name).map(e => (e as { id: string }).id)])
  const free = !used.has(s.id) && !(`${name}/${s.id}` in (now.taken ?? {}))
  const id = free ? s.id : nextId(into, ctx.events, 'n')
  const to = `${name}/${id}`
  const emit: RoadmapEvent[] = [
    {
      kind: 'add',
      at: ctx.now,
      session: ctx.session,
      track: name,
      id,
      title: s.title,
      phase: into.phases[into.phases.length - 1]?.name ?? FOLLOW_UPS,
      checkpoint: s.checkpoint || undefined,
      blockedBy: s.blockedBy.length ? s.blockedBy : undefined,
      why: s.why,
      scope: s.scope,
      doneWhen: s.doneWhen,
      review: s.review,
      origin,
    },
    { kind: 'take', at: ctx.now, session: ctx.session, track: t.name, id: s.id, to, origin, actor: origin === 'person' ? 'person' : ctx.actor },
  ]
  return {
    ok: true,
    text: `Took ${ref2} "${s.title}" into ${name}: it is ${to} now, with its history${s.priority ? ` and priority ${s.priority}` : ''}. ${ref2} still leads there; what waited on it waits on ${to}.${hiddenNote(ctx, emit, name, id)}`,
    emit,
    track: name,
    toast: `→ ${ref2} taken into ${name}`,
  }
}

/** The review a follow-up gets unless it names one: any reviewer will do. */
const FOLLOW_UP_REVIEW: RoadmapReviewPolicy = { required: true, independence: 'any', mode: 'standard' }

/** Close work on a step: what shipped, the evidence, and follow-ups filed in the backlog. */
/**
 * Follow-ups go to the track's Follow-ups phase, set aside in the backlog: the person decides when they
 * are worked on. Appends the events to `emit` and returns the line that lists them (empty if none).
 */
function addFollowUps(ctx: ActionContext, emit: RoadmapEvent[], trackName: string, input: unknown): string {
  const raw = Array.isArray(input) ? (input as { title?: unknown; priority?: unknown; review?: unknown; why?: unknown }[]) : []
  const added: string[] = []
  let at = ctx.now + 1
  for (const f of raw) {
    const title = text(f.title)
    if (!title) continue
    const all = [...ctx.events, ...emit]
    const track = fold(all, [], ctx.now).tracks.find(t => t.name === trackName)
    if (!track) break
    const id = nextId(track, all, 'f')
    const priority = PRIORITIES.includes(f.priority as RoadmapPriority) ? (f.priority as RoadmapPriority) : undefined
    // A follow-up is usually small (a test, a note in a doc): it takes any review, not the track's, unless
    // it says otherwise. Raising it later is explicit (edit).
    const review = readPolicy(f.review).policy ?? FOLLOW_UP_REVIEW
    emit.push({ kind: 'add', at: at++, session: ctx.session, track: trackName, id, title, phase: FOLLOW_UPS, why: text(f.why), review, origin: 'agent' })
    emit.push({ kind: 'triage', at: at++, session: ctx.session, track: trackName, id, backlog: true, priority, origin: 'agent' })
    added.push(`${trackName}/${id} ${title}`)
  }
  return added.length ? `\nFollow-ups set aside in the backlog for the person to schedule:\n${added.map(x => `- ${x}`).join('\n')}` : ''
}

export function doneAction(ctx: ActionContext, input: Record<string, unknown>): ActionResult {
  const now = fold(ctx.events, [], ctx.now)
  const ref = resolveRef(now, String(input.step ?? ''), ctx.track)
  if (!ref || !now.tracks.find(t => t.name === ref.track)?.steps.some(s => s.id === ref.id)) return unknownStep(ctx, input.step)
  const shipped = text(input.shipped)
  if (!shipped) return refused('Say what shipped: `shipped` is required.')
  const ref2 = `${ref.track}/${ref.id}`
  const status: RoadmapStatus = input.status === 'failed' ? 'failed' : 'done'
  const emit: RoadmapEvent[] = [
    {
      kind: 'step',
      at: ctx.now,
      session: ctx.session,
      track: ref.track,
      id: ref.id,
      status,
      note: shipped,
      evidence: text(input.evidence),
      origin: 'agent',
      actor: ctx.actor,
    },
  ]
  const ups = addFollowUps(ctx, emit, ref.track, input.follow_ups)
  const s = after(ctx, emit, ref.track, ref.id)
  const state = s?.status === 'awaiting' ? waiting(s) : (s?.status ?? status)
  return {
    ok: true,
    text: `${ref2} → ${state}.${closedNote(ctx, emit, ref.track, ref.id)}${ups}`,
    emit,
    track: ref.track,
    focus: ref2,
    toast: s?.status === 'done' ? `✓ ${ref2}` : s?.status === 'awaiting' && !s.reviewPending ? `◆ ${ref2} awaits your confirmation` : s?.reviewPending ? `⚖ ${ref2} waits for a review` : undefined,
  }
}

const GROUNDS = ['done-when', 'regression', 'real-use', 'serious', 'no'] as const
const LEVELS = ['high', 'medium', 'low'] as const

/** A review's findings as given, checked: each with its scenario, likelihood, impact and whether it blocks. */
function readFindings(raw: unknown): { findings: RoadmapFinding[]; error?: string } {
  if (raw === undefined || raw === null) return { findings: [] }
  if (!Array.isArray(raw)) return { findings: [], error: 'findings is a list' }
  const findings: RoadmapFinding[] = []
  for (const [i, x] of raw.entries()) {
    const f = (x ?? {}) as Record<string, unknown>
    const [title, scenario, impact] = [text(f.title), text(f.scenario), text(f.impact)]
    const who = title ? `"${title}"` : `finding ${i + 1}`
    if (!title || !scenario || !impact) return { findings, error: `${who} needs a title, a scenario (what has to happen for it to go wrong) and an impact` }
    if (!LEVELS.includes(f.likelihood as 'low')) return { findings, error: `${who} needs a likelihood: high, medium or low` }
    if (!GROUNDS.includes(f.blocks as 'no')) return { findings, error: `${who} needs blocks: done-when, regression, real-use, serious, or no` }
    if (f.blocks === 'real-use' && f.likelihood === 'low') {
      return { findings, error: `${who} is unlikely, so it does not block as real-use: blocks "serious" if it loses data, money or security, else "no"` }
    }
    findings.push({ title, scenario, likelihood: f.likelihood as 'low', impact, blocks: f.blocks as 'no' })
  }
  return { findings }
}

/** Record a review of a step's work, as the reviewer. Says whether it satisfies the step's policy. */
export function reviewAction(ctx: ActionContext, input: Record<string, unknown>, carried?: RoadmapFinding[]): ActionResult {
  const now = fold(ctx.events, [], ctx.now)
  const ref = resolveRef(now, String(input.step ?? ''), ctx.track)
  const step = ref && now.tracks.find(t => t.name === ref.track)?.steps.find(s => s.id === ref.id)
  if (!ref || !step) return unknownStep(ctx, input.step)
  if (ctx.channel === 'cli' && family(ctx.actor) === 'claude') {
    return refused('Claude records reviews with its own roadmap review tool, where the host vouches for who it is — not through the CLI.')
  }
  // Starting a review is this chat's activity, not the step's state: nothing is written, the step and its
  // report stay as they are, and Working now shows the chat on it.
  if (input.start === true || input.start === 'true') {
    const r2 = `${ref.track}/${ref.id}`
    return {
      ok: true,
      text: `Reviewing ${r2}: the step stays as reported. Read its brief (roadmap step ${r2}), then record your verdict with roadmap review ${r2} --verdict pass|findings|fail --evidence "…".\n${BLOCKING_RULE}`,
      emit: [],
      track: ref.track,
      focus: r2,
    }
  }
  const verdict = input.verdict
  if (verdict !== 'pass' && verdict !== 'findings' && verdict !== 'fail') {
    return refused('verdict is pass, findings (passed with findings to follow up) or fail.')
  }
  // A review reviews the work last reported done. A fail of work not (yet) reported done is still worth
  // keeping — a round in its history, which closes nothing — but a pass of it could never count, so it is
  // refused rather than recorded as a trap: report the work done first, then review that.
  const unreported = step.reportedAt === undefined || ctx.now <= step.reportedAt
  if (unreported && verdict !== 'fail') {
    return refused(
      step.reportedAt === undefined
        ? `${ref.track}/${ref.id} has no work reported done, so a ${verdict} cannot count yet. Its implementer reports the work first — roadmap done ${ref.track}/${ref.id}, saying it waits for review; that comes before any push or merge — and then you review that. Ask the implementing chat (or the person) for it. A fail is recorded at any time, as a round of its history.`
        : `This ${verdict} is from before ${ref.track}/${ref.id} was last reported done, so it reviewed earlier work and cannot count for this one: review the work as reported now. A fail is recorded at any time, as a round of its history.`,
    )
  }
  // A fail names what blocks; what does not block never holds a step back. A review carried over from another
  // tool's log is recorded as it was given.
  const read = carried ? { findings: carried, error: undefined } : readFindings(input.findings)
  if (read.error) return refused(`Not recorded: ${read.error}.`)
  const holds = read.findings.some(blocking)
  if (!carried && verdict === 'fail' && !holds) {
    return refused(
      `Not recorded: a fail needs at least one finding that blocks, in \`findings\` ({ title, scenario, likelihood, impact, blocks }). ` +
        `If none does, the verdict is findings: the step passes and they go to the backlog.\n${BLOCKING_RULE}`,
    )
  }
  if (!carried && verdict !== 'fail' && holds) return refused(`Not recorded: a finding that blocks makes the verdict fail, not ${verdict}.`)
  if (!carried && verdict === 'pass' && read.findings.length) return refused('Not recorded: a pass has no findings; with findings that do not block the verdict is findings.')
  const ev: Extract<RoadmapEvent, { kind: 'review' }> = {
    kind: 'review',
    at: ctx.now,
    session: ctx.session,
    track: ref.track,
    id: ref.id,
    actor: ctx.actor,
    verdict,
    evidence: text(input.evidence),
    note: text(input.note),
    via: ctx.via,
    // What the reviewer says it did: kept beside the verdict so a weaker review shows as one. Never checked.
    mode: input.mode === 'adversarial' || input.mode === 'standard' ? input.mode : undefined,
    fresh: flag(input.fresh),
    ranTests: flag(input.ran_tests ?? input.ranTests),
    findings: read.findings.length ? read.findings : undefined,
  }
  const ref2 = `${ref.track}/${ref.id}`
  // A reviewer's findings to follow up become follow-up steps, as a worker's do with done.
  const emit: RoadmapEvent[] = [ev]
  // So do the findings that do not block, once each: a later round that names one again files nothing.
  const known = new Set(now.tracks.find(t => t.name === ref.track)!.steps.map(x => x.title.toLowerCase()))
  const later = carried
    ? []
    : read.findings
        .filter(f => !blocking(f) && !known.has(f.title.toLowerCase()))
        .map(f => ({ title: f.title, priority: f.likelihood === 'low' ? 'P3' : 'P2', why: `Found in the review of ${ref2}: ${f.scenario} Likelihood: ${f.likelihood}. Impact: ${f.impact}` }))
  const asked = Array.isArray(input.follow_ups) ? input.follow_ups : []
  const ups = addFollowUps(ctx, emit, ref.track, [...asked, ...later.filter(f => !asked.some(a => text(a?.title)?.toLowerCase() === f.title.toLowerCase()))])
  const filed = emit.filter(x => x.kind === 'add').length
  if (filed) ev.followUps = filed
  const s = after(ctx, emit, ref.track, ref.id)
  const short = declaredShort(step.review, { actor: ctx.actor, session: ctx.session, verdict, at: ctx.now, mode: ev.mode })
  const counts = step.review?.required
    ? qualifies(step.review, step.implementer, { actor: ctx.actor, session: ctx.session, verdict, at: ctx.now, via: ctx.via })
    : true
  const why = !counts
    ? step.review?.independence === 'cross-model' && ctx.via === 'declared'
      ? ` It does not satisfy the policy: "${ctx.actor}" is only declared (--actor), with no host behind it, and a cross-model review needs one. Run the review from inside the other model's own tool.`
      : step.review?.independence === 'cross-model'
      ? ` It does not satisfy the policy: the reviewer (${family(ctx.actor)}) is the same model family as the implementer (${family(step.implementer?.actor)}). Ask another model to review.`
      : ' It does not satisfy the policy: the reviewer is the session that implemented it.'
    : ''
  const state =
    s?.status === 'done'
      ? 'done'
      : s?.status === 'awaiting'
        ? `awaiting (${s.reviewPending ? 'review still owed' : s.reviewState === 'reviewed' ? 'reviewed: a cross-model review is confirmed by the person in the Roadmap pane' : 'the person confirms'})`
        : s?.status
  return {
    ok: true,
    text: unreported
      ? `Review of ${ref2} recorded as a round of its history: fail, on work not reported done${step.reportedAt === undefined ? '' : ' since'}. It closes and reopens nothing; the step is ${state}.${ups}`
      : `Review of ${ref2} recorded: ${verdict}.${why}${short ? ` Note: its policy asks for an adversarial review and this one is ${short.startsWith('declared') ? 'declared standard' : 'not declared adversarial'} (pass mode: "adversarial" if it was); the person sees that beside the verdict.` : ''} The step is ${state}.${ups}`,
    emit,
    track: ref.track,
    toast: counts ? `⚖ ${ref2} reviewed: ${verdict}` : undefined,
  }
}

/** One step's brief. Takes hold of the step only when this chat holds nothing yet. */
export function stepAction(ctx: ActionContext, input: Record<string, unknown>): ActionResult {
  const board = fold(ctx.events, ctx.lives, ctx.now)
  const ref = resolveRef(board, String(input.step ?? ''), ctx.track)
  const base = ref && brief(board, ref.track, ref.id, ctx.session)
  if (!ref || !base) return unknownStep(ctx, input.step)
  const step = board.tracks.find(t => t.name === ref.track)?.steps.find(s => s.id === ref.id)
  const lines = [base]
  if (step?.review?.required) {
    const impl = family(step.implementer?.actor ?? ctx.actor)
    if (step.review.independence === 'cross-model' && impl === 'claude' && ctx.hints?.codexInstalled && !board.secondModel?.off) {
      lines.push(
        // Where a review comes from is the person's call: the mod says what is required and how a verdict
        // gets recorded, never which tool or loop to run.
        `Codex is installed here. When Codex reviews it, Codex records the verdict itself with: ` +
          `${ctx.hints.cli ?? 'node ~/.claude/mods/roadmap/cli/roadmap.mjs'} review ${ref.track}/${ref.id} --verdict pass|findings|fail --evidence "…". ` +
          `If that review ran read-only and could not write it (claudex-loop reviews that way), carry its verdict over after each round: ` +
          `${ctx.hints.cli ?? 'node ~/.claude/mods/roadmap/cli/roadmap.mjs'} review ${ref.track}/${ref.id} --from-codex <the round's result.json> ` +
          `(the verdict is read from Codex's own session log; add --follow-ups to file a passed review's findings).`,
      )
    }
  }
  if (ref.from) lines.unshift(`${ref.from} was taken into ${ref.track}/${ref.id}; it is that step now:`)
  const said = lines.join('\n')
  return { ok: true, text: said, emit: [], track: ref.track, focus: ctx.focus ? undefined : `${ref.track}/${ref.id}` }
}

/** Every track's open steps, and the other chats working now. */
export function statusAction(ctx: ActionContext, input: Record<string, unknown> = {}): ActionResult {
  const board = fold(ctx.events, ctx.lives, ctx.now)
  const all = input.all === true || input.all === 'true'
  // Who works where is project context too: other projects' chats stay out unless all is asked.
  const scoped = forProject(board, all ? '*' : ctx.project)
  const live = scoped.sessions.filter(s => s.isLive && s.id !== ctx.session && workingIn(scoped, s))
  const others = live.length
    ? `\nOther sessions working now:\n${live
        .map(s => `- ${s.title}${s.focus ? ` [holds ${s.focus}]` : s.track ? ` [${s.track}]` : ''}${s.activity ? ` → ${s.activity}` : ''}`)
        .join('\n')}`
    : ''
  return { ok: true, text: summary(board, { open: 50, project: all ? '*' : ctx.project }) + others, emit: [] }
}

/** The most characters of notes one read answers with; older entries come with `skip`. */
const NOTES_READ_MAX = 20_000

/**
 * Read a project's coordinator notes, or — the chat the person made its coordinator only — add an entry
 * and/or replace the state now. Entries are never changed: a correction is a new entry.
 */
export function notesAction(ctx: ActionContext, input: Record<string, unknown> = {}): ActionResult {
  const board = fold(ctx.events, ctx.lives, ctx.now)
  const held = heldNotes(board, ctx.project, ctx.session)
  const project = held ?? ctx.project
  if (!project) return refused('This chat works in no project, so there are no coordinator notes for it.')
  const notes = board.notes?.[project]
  const [entry, state] = [text(input.entry), text(input.state)]
  if (!entry && !state) {
    if (input.entry !== undefined || input.state !== undefined) return refused('Not saved: the text is empty.')
    const skip = Math.max(0, Math.floor(Number(input.skip) || 0))
    if (!notes || (!notes.state && !notes.entries.length)) return { ok: true, text: 'No coordinator notes in this project yet.', emit: [] }
    const by = notes.holder ? `kept by ${notes.holder.session === ctx.session ? 'this chat' : notes.holder.title}` : 'no coordinator now'
    return { ok: true, text: `Coordinator notes (${by}), newest first:\n\n${notesText(notes, { tz: ctx.tz ?? 0, max: NOTES_READ_MAX, skip })}`, emit: [] }
  }
  if (ctx.channel === 'cli') return refused('Not saved: coordinator notes are written with the roadmap notes tool of the coordinator chat; the CLI only reads them.')
  if (!held) {
    return refused(
      `Not saved: only this project's coordinator writes its notes${notes?.holder ? `, and that is ${notes.holder.title}` : ', and it has none'}. ` +
        'The person gives the role to a chat in its Roadmap pane; do not write the notes another way. You can read them.',
    )
  }
  for (const [what, said, max] of [['entry', entry, ENTRY_MAX], ['state', state, STATE_MAX]] as const) {
    if (said && said.length > max) return refused(`Not saved: the ${what} is ${said.length} characters, the limit is ${max}. Shorten it by ${said.length - max}.`)
  }
  return {
    ok: true,
    text: `Saved: ${[entry ? 'entry added' : '', state ? 'state now replaced' : ''].filter(Boolean).join(', ')}.`,
    emit: [{ kind: 'journal', at: ctx.now, session: ctx.session, project, entry, state, actor: ctx.actor }],
  }
}

/**
 * A review Codex wrote as text, outside claudex-loop: exactly one verdict line — "Verdict: REVISE",
 * "**Verdict:** APPROVED", or a first line that starts with the bare word ("**REVISE**", "APPROVED for …") —
 * the first numbered list after it its findings; with APPROVED, a numbered line that starts with FIXED confirms a
 * fix and is no finding. Anything less certain reads as nothing.
 */
function proseReview(msg: string): { verdict: string; summary: string; findings: { id: string; evidence: string }[] } | undefined {
  const lines = msg.split('\n')
  const at: number[] = []
  const verdicts = new Set<string>()
  const first = lines.findIndex(l => l.trim())
  lines.forEach((l, i) => {
    const labelled = /^[\s#>*_-]*verdict\b[\s*_:\u2013\u2014-]*(APPROVED|REVISE|BLOCKED)\b/i.test(l)
    const leading = i === first && /^[\s#>*_]*(APPROVED|REVISE|BLOCKED)\b/.test(l)
    if (!labelled && !leading) return
    at.push(i)
    for (const w of l.toUpperCase().match(/\b(?:APPROVED|REVISE|BLOCKED)\b/g) ?? []) verdicts.add(w)
  })
  if (at.length !== 1 || verdicts.size !== 1) return undefined
  const verdict = [...verdicts][0]!
  // The first numbered list after it: a list that starts again (coverage, notes) is not findings.
  const numbered: string[] = []
  let prev = 0
  for (const l of lines.slice(at[0]! + 1)) {
    const m = /^\s*(\d+)[.)]\s+(\S.*)$/.exec(l)
    if (!m) continue
    if (Number(m[1]) <= prev) break
    prev = Number(m[1])
    numbered.push(m[2]!.trim())
  }
  const findings = numbered
    .filter(l => !(verdict === 'APPROVED' && /^[*_\s]*FIXED\b/.test(l)))
    .map((evidence, n) => ({ id: `#${n + 1}`, evidence }))
  const summary = msg.trim().replace(/\s+/g, ' ')
  return { verdict, summary: summary.length > 600 ? `${summary.slice(0, 600)}…` : summary, findings }
}

/**
 * A Codex review carried over from Codex's own session log (`~/.codex/sessions/…/rollout-…-<id>.jsonl`),
 * for a Codex run that could not write the roadmap itself (a read-only sandbox, as claudex-loop runs it).
 * The verdict is read from what the Codex harness recorded — its final message: a claudex-loop review
 * result, or for a review run outside the loop one verdict line — never from the relaying agent's words. It is dated when Codex finished,
 * so it counts only for work reported done before that; recorded as Codex, `via: "codex-session"`, with
 * the session id to audit it by. Like any cross-model pass, the person confirms it.
 */
export function codexReviewAction(
  ctx: ActionContext,
  input: { step?: unknown; rollout: string; followUps?: boolean },
): ActionResult {
  const lines = input.rollout
    .split('\n')
    .map(l => {
      try {
        return l.trim() ? (JSON.parse(l) as { type?: string; timestamp?: string; payload?: Record<string, unknown> }) : undefined
      } catch {
        return undefined
      }
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
  const meta = lines.find(e => e.type === 'session_meta')?.payload
  const id = text(meta?.id) ?? text(meta?.session_id)
  if (!id) return refused('That is not a Codex session log: it has no session_meta.')
  const models = [...new Set(lines.filter(e => e.type === 'turn_context').map(e => text(e.payload?.model)).filter((m): m is string => !!m))]
  if (models.some(m => family(m) === 'claude')) return refused(`Codex session ${id} ran a Claude model (${models.join(', ')}): not another model's review.`)
  const done = [...lines].reverse().find(e => e.type === 'event_msg' && e.payload?.type === 'task_complete')
  const last = text(done?.payload?.last_agent_message)
  const at = Date.parse(done?.timestamp ?? '')
  if (!done || !last || !Number.isFinite(at)) return refused(`Codex session ${id} did not finish with an answer: nothing to record.`)
  let result: { verdict?: unknown; summary?: unknown; findings?: unknown; coverage?: unknown; limitations?: unknown } | undefined
  try {
    result = JSON.parse(last.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {
    result = undefined
  }
  // Outside claudex-loop a review ends in text: one verdict line, numbered findings after it.
  const outside = !result || typeof result !== 'object'
  if (outside) result = proseReview(last)
  if (!result || !['APPROVED', 'REVISE', 'BLOCKED'].includes(String(result.verdict))) {
    return refused(
      `Codex session ${id} ended with neither a claudex-loop review result nor one readable verdict line ` +
        `("Verdict: APPROVED", "REVISE" or "BLOCKED", or the bare word opening its answer): record that review by hand.`,
    )
  }
  if (result.verdict === 'BLOCKED') {
    const why = Array.isArray(result.limitations) ? result.limitations.join('; ') : ''
    return refused(`Codex could not review it (BLOCKED${why ? `: ${why}` : ''}): no verdict to record.`)
  }
  const findings = (Array.isArray(result.findings) ? result.findings : []) as { id?: string; severity?: string; path?: string; evidence?: string; fix?: string }[]
  const verdict = result.verdict === 'REVISE' ? 'fail' : findings.length ? 'findings' : 'pass'
  const now = fold(ctx.events, [], ctx.now)
  const ref = resolveRef(now, String(input.step ?? ''), ctx.track)
  const step = ref && now.tracks.find(t => t.name === ref.track)?.steps.find(s => s.id === ref.id)
  if (!ref || !step) return unknownStep(ctx, input.step)
  const r2 = `${ref.track}/${ref.id}`
  if (ctx.events.some(e => e.kind === 'review' && e.track === ref.track && e.id === ref.id && e.session === id && e.at === at)) {
    return refused(`Codex session ${id} is already recorded on ${r2}.`)
  }
  const coverage = Array.isArray(result.coverage) ? result.coverage.filter((x): x is string => typeof x === 'string') : []
  const evidence = [
    text(result.summary),
    findings.length ? `${findings.length} finding${findings.length === 1 ? '' : 's'}: ${findings.map(f => `${f.id ?? '?'} ${f.severity ?? ''}`.trim()).join(', ')}` : '',
    coverage.length ? `inspected: ${coverage.join('; ')}` : '',
  ]
    .filter(Boolean)
    .join(' — ')
  // What a passed review still asks for can become follow-ups; what a failed one asks for is the fix itself.
  const follow =
    input.followUps && verdict === 'findings'
      ? findings.map(f => ({ title: `${f.id ? `${f.id}: ` : ''}${(f.fix ?? f.evidence ?? '').slice(0, 160)}`, priority: f.severity === 'high' ? 'P1' : f.severity === 'medium' ? 'P2' : 'P3' }))
      : []
  const res = reviewAction(
    { ...ctx, actor: 'codex', via: 'codex-session', session: id, now: at, channel: 'cli' },
    {
      step: r2,
      verdict,
      evidence,
      note: `from Codex session ${id}${models.length ? ` (${models.join(', ')})` : ''}${outside ? ', outside claudex-loop: verdict read from its final text' : ''}`,
      follow_ups: follow,
    },
    findings.map(f => {
      // claudex-loop rates severity (only low may stand in an approval); text says "blocks" or "not blocking".
      const said = f.evidence ?? ''
      const blocks = f.severity
        ? f.severity === 'low' ? 'no' : 'yes'
        : /\b(not[ -]blocking|non-?blocking|does not block)\b/i.test(said) ? 'no' : /\bblock(s|ing)\b/i.test(said) ? 'yes' : undefined
      return { title: `${f.id ? `${f.id}: ` : ''}${said || f.fix || 'finding'}`.slice(0, 300), blocks: verdict === 'fail' ? blocks : 'no' }
    }),
  )
  return res.ok ? { ...res, text: `${res.text}\nCarried over from Codex session ${id}, finished ${new Date(at).toISOString()}.` } : res
}
