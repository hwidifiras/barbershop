// "Avec temps de pose" (SCOPE.md §6 step S3, SPEC 4.41). Pure, unit-tested in tests/unit/barbershop-pose.spec.ts.
//
// A service may have three parts: work (pose_after_min), waiting (pose_min, the barber is free), work again
// (the rest of duration_min). Protein at Daly coiff: 15 / 45 / 30 = 90 min.
// A booked visit keeps its waiting window (appointments.pose_from / pose_until). Everything that decides whether a
// barber is busy (booking page, /api/book, the database lock check_slot_availability, the delay estimate) only counts
// the work parts. A visit without a pose (every service before S3) is one block, exactly as before.
//
// One pose per visit. With extras, the pose service is done last: coupe 30 + protéine 15/45/30 = 2 h, waiting
// 0:45–1:30. (A pack with its own time, e.g. the cut inside the last part, is step S4.)

export const POSE_STEP = 5

export interface PoseFields { pose_after_min?: number | null; pose_min?: number | null; duration_min: number }

/** The three parts of a service, or null when it has no pose (or the stored numbers are not usable). */
export function poseOf(s: PoseFields): { after: number; len: number; final: number } | null {
  const after = Number(s.pose_after_min)
  const len = Number(s.pose_min)
  const total = Number(s.duration_min)
  if (!s.pose_after_min || !s.pose_min) return null
  if (!Number.isInteger(after) || !Number.isInteger(len) || !Number.isInteger(total)) return null
  const final = total - after - len
  if (after < POSE_STEP || len < POSE_STEP || final < POSE_STEP) return null
  return { after, len, final }
}

/** What the owner types in Réglages: each part a multiple of 5, at least 5 min. Null = fine. */
export function poseInputError(after: number, len: number, final: number): 'step' | null {
  const ok = (n: number) => Number.isInteger(n) && n >= POSE_STEP && n % POSE_STEP === 0 && n <= 600
  return ok(after) && ok(len) && ok(final) ? null : 'step'
}

/** Where the waiting sits inside a visit: minutes from the start, and its length. */
export interface VisitPose { offset: number; len: number }

/**
 * The pose of a whole visit (main service + extras, or an offer's services). `lines` are the booked services in any
 * order; `services` gives their pose numbers. Two pose services in one visit: error (callers then treat the visit as one block, the safe side).
 */
export function visitPose(
  lines: { service_id: string; duration_min: number }[],
  services: Map<string, PoseFields>,
): { ok: true; pose: VisitPose | null } | { ok: false; error: 'two_poses' } {
  const total = lines.reduce((t, l) => t + (Number(l.duration_min) || 0), 0)
  let found: { line: { duration_min: number }; pose: NonNullable<ReturnType<typeof poseOf>> } | null = null
  for (const l of lines) {
    const s = services.get(l.service_id)
    const p = s ? poseOf(s) : null
    if (!p) continue
    if (found) return { ok: false, error: 'two_poses' }
    found = { line: l, pose: p }
  }
  if (!found) return { ok: true, pose: null }
  // The pose service is done last: everything else comes first.
  const offset = total - Number(found.line.duration_min) + found.pose.after
  return { ok: true, pose: { offset, len: found.pose.len } }
}

/** The work parts of a visit starting at `start` (minutes or ms, same unit as `duration`), pose excluded. */
export function workParts(start: number, duration: number, pose: VisitPose | null | undefined, unit = 1): [number, number][] {
  const end = start + duration * unit
  if (!pose) return [[start, end]]
  const from = start + pose.offset * unit
  const until = from + pose.len * unit
  if (from <= start || until >= end) return [[start, end]] // not a usable window: treat as one block (safe)
  return [[start, from], [until, end]]
}

/** Whether a visit shaped like this collides with busy ranges (only its work parts count). */
export function partsCollide(parts: [number, number][], busy: { start: number; end: number }[]): boolean {
  return parts.some(([s, e]) => busy.some((b) => s < b.end && b.start < e))
}

/** The ISO pose window to store on an appointment, or nulls. */
export function poseColumns(startsAtMs: number, pose: VisitPose | null | undefined): { pose_from: string | null; pose_until: string | null } {
  if (!pose) return { pose_from: null, pose_until: null }
  const from = startsAtMs + pose.offset * 60_000
  return { pose_from: new Date(from).toISOString(), pose_until: new Date(from + pose.len * 60_000).toISOString() }
}

/** A booked visit as busy ranges: two around its pose, else one (for the owner's and barbers' free-time lists). */
export function splitBooked<T extends { starts_at: string; ends_at: string; pose_from?: string | null; pose_until?: string | null }>(a: T): { starts_at: string; ends_at: string }[] {
  const s = Date.parse(a.starts_at), e = Date.parse(a.ends_at)
  const pf = a.pose_from ? Date.parse(a.pose_from) : NaN, pu = a.pose_until ? Date.parse(a.pose_until) : NaN
  if (pf > s && pu > pf && e > pu) return [{ starts_at: a.starts_at, ends_at: a.pose_from! }, { starts_at: a.pose_until!, ends_at: a.ends_at }]
  return [{ starts_at: a.starts_at, ends_at: a.ends_at }]
}
