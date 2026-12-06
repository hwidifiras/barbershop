// The line of clients drawn as markers (docs/barbershop-mode/SPEC.md 4.17): finished (✓), in the chair (✂),
// waiting (person) and, for a client looking up their own appointment, "Vous". Counts only, never who.
// Used by the client's lookup (my-appointments.tsx) and the public "En ce moment au salon" block.

import { Check, Scissors, User } from 'lucide-react'
import { fr, fmt } from '@/lib/barbershop-fr'
import { DONE_SHOWN } from '@/lib/barbershop-delay'
import styles from './barber-booking.module.css'

const L = fr.booking
const MAX_WAITING = 5

type Kind = 'done' | 'current' | 'waiting' | 'you' | 'youNow'

function Marker({ kind }: { kind: Kind }) {
  const icon = kind === 'done' ? <Check size={14} strokeWidth={3} />
    : kind === 'current' ? <Scissors size={15} />
    : kind === 'waiting' ? <User size={15} />
    : null
  return (
    <span className={styles.qMarker} data-kind={kind} aria-hidden>
      {icon ?? L.queueYou}
    </span>
  )
}

function More({ n }: { n: number }) {
  return <span className={styles.qMore} aria-hidden>+{n}</span>
}

/** done ✓ · current ✂ · waiting 👤 · then "Vous" (optional). */
export function QueueStrip({ done, current, waiting, you, label }: {
  done: number; current: 'you' | 'other' | boolean | null; waiting: number; you?: boolean; label: string
}) {
  // The server already sends 0 or DONE_SHOWN (never the real number); capped again here to be safe.
  const shownDone = Math.min(done, DONE_SHOWN)
  const shownWaiting = Math.min(waiting, MAX_WAITING)
  const someoneElse = current === true || current === 'other'
  return (
    <div className={styles.qStrip} role="img" aria-label={label}>
      {Array.from({ length: shownDone }, (_, i) => <Marker key={`d${i}`} kind="done" />)}
      {someoneElse && <Marker kind="current" />}
      {Array.from({ length: shownWaiting }, (_, i) => <Marker key={`w${i}`} kind="waiting" />)}
      {waiting > MAX_WAITING && <More n={waiting - MAX_WAITING} />}
      {you && <Marker kind={current === 'you' ? 'youNow' : 'you'} />}
    </div>
  )
}

/** Small legend under a strip, only the kinds that appear. */
export function QueueLegend({ done, current, waiting }: { done: boolean; current: boolean; waiting: boolean }) {
  return (
    <div className={styles.qLegend} aria-hidden>
      {done && <span><Marker kind="done" /> {L.queueDone}</span>}
      {current && <span><Marker kind="current" /> {L.queueCurrent}</span>}
      {waiting && <span><Marker kind="waiting" /> {L.queueWaiting}</span>}
    </div>
  )
}

/** The client's own line, under their appointment of today. */
export function ClientQueueView({ queue }: { queue: { done: number; current: 'you' | 'other' | null; ahead: number } }) {
  const { done, current, ahead } = queue
  const sentence = current === 'you' ? L.queueYourTurn
    : ahead === 0 ? (current === 'other' ? L.queueInChair + ' ' + L.queueAheadNone : L.queueAheadNone)
    : ahead === 1 ? L.queueAheadOne : fmt(L.queueAheadMany, { n: ahead })
  return (
    <div className={styles.qBox}>
      <div className={styles.qTitle}>{L.queueTitle}</div>
      <QueueStrip done={done} current={current} waiting={ahead} you label={sentence} />
      <div className={styles.qSentence} role="status">{sentence}</div>
      <QueueLegend done={done > 0} current={current === 'other'} waiting={ahead > 0} />
    </div>
  )
}

export interface FloorBarber {
  id: string; name: string; avatar_url: string | null
  queue: { done: number; current: boolean; waiting: number; delayMin: number }
}

/** Public "En ce moment au salon": one row per barber (own switch in Settings, off by default). */
export function ShopFloor({ barbers, updatedAt }: { barbers: FloorBarber[]; updatedAt: string }) {
  if (barbers.length === 0) return null
  return (
    <section className={styles.floor} aria-label={L.floorTitle}>
      <div className={styles.floorHead}>
        <h2 className={`${styles.h3} ${styles.floorTitle}`}><span className={styles.liveDot} aria-hidden />{L.floorTitle}</h2>
        <span className={styles.floorUpdated}>{fmt(L.floorUpdated, { time: updatedAt })}</span>
      </div>
      {barbers.map((b) => {
        const q = b.queue
        const status = q.current ? L.floorBusy : L.floorFree
        const parts = [
          q.waiting > 0 ? (q.waiting === 1 ? L.floorWaitingOne : fmt(L.floorWaitingMany, { n: q.waiting })) : null,
        ].filter(Boolean)
        return (
          <div key={b.id} className={styles.floorRow}>
            {b.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.avatar_url} alt="" className={styles.floorAvatar} />
            ) : (
              <span className={styles.floorAvatar}>{b.name.trim()[0]?.toUpperCase()}</span>
            )}
            <div className={styles.floorBody}>
              <div className={styles.floorName}>
                <span>{b.name}</span>
                <span className={styles.floorStatus} data-busy={q.current}>{status}</span>
                {q.delayMin > 0 && <span className={styles.floorDelay}>{fmt(L.floorDelay, { n: q.delayMin })}</span>}
              </div>
              {(q.done > 0 || q.current || q.waiting > 0) && (
                <QueueStrip done={q.done} current={q.current} waiting={q.waiting} label={[status, ...parts].join(', ')} />
              )}
              {parts.length > 0 && <div className={styles.floorMeta}>{parts.join(' · ')}</div>}
            </div>
          </div>
        )
      })}
    </section>
  )
}
