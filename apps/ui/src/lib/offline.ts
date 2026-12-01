/**
 * Offline queue for small, safe writes (habit logs, quick-add tasks, parking-lot notes, task done).
 * If the network is down the write is stored locally and replayed in order when the connection returns.
 * Server-time actions (starting/ending focus sessions) are never queued: they must happen online.
 */
import { isNetworkError } from './net'
import { supabase } from './supabase'

export { isNetworkError }

export type QueuedOp =
  | { kind: 'insert'; table: 'tasks' | 'distraction_notes'; row: Record<string, unknown> }
  | { kind: 'upsert'; table: 'habit_logs'; row: Record<string, unknown>; onConflict: string }
  | { kind: 'update'; table: 'tasks'; id: string; patch: Record<string, unknown> }

const KEY = 'sirenless.offline.queue'
const listeners = new Set<(n: number) => void>()

function read(): QueuedOp[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as QueuedOp[]
  } catch {
    return []
  }
}
function write(q: QueuedOp[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(q))
  } catch {
    /* storage full/unavailable: nothing we can do */
  }
  listeners.forEach((l) => l(q.length))
}

export const pendingCount = (): number => read().length
export function onQueueChange(fn: (n: number) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

async function run(op: QueuedOp): Promise<string | null> {
  const r =
    op.kind === 'insert'
      ? await supabase.from(op.table).insert(op.row as never)
      : op.kind === 'upsert'
        ? await supabase.from(op.table).upsert(op.row as never, { onConflict: op.onConflict })
        : await supabase.from(op.table).update(op.patch as never).eq('id', op.id)
  return r.error ? r.error.message : null
}

/**
 * Do the write now; if the device is offline (or the request fails at the network level), queue it.
 * Returns 'done' | 'queued'. Real errors (validation, proof-of-work, RLS) still throw.
 */
export async function writeOrQueue(op: QueuedOp): Promise<'done' | 'queued'> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    write([...read(), op])
    return 'queued'
  }
  let err: string | null
  try {
    err = await run(op)
  } catch (e) {
    err = e instanceof Error ? e.message : String(e)
  }
  if (!err) return 'done'
  if (isNetworkError(err)) {
    write([...read(), op])
    return 'queued'
  }
  throw new Error(err)
}

let flushing = false
/** Replay queued writes in order. Stops at the first network failure; drops ops the server rejects (and reports them). */
export async function flush(): Promise<void> {
  if (flushing) return
  flushing = true
  try {
    let q = read()
    while (q.length) {
      let err: string | null
      try {
        err = await run(q[0]!)
      } catch (e) {
        err = e instanceof Error ? e.message : String(e)
      }
      if (err && isNetworkError(err)) break
      if (err) console.warn('offline op rejected by server, dropped:', err)
      q = q.slice(1)
      write(q)
    }
  } finally {
    flushing = false
  }
}

export function startOfflineQueue(): void {
  if (typeof window === 'undefined') return
  window.addEventListener('online', () => void flush())
  setInterval(() => void flush(), 30_000)
  void flush()
}
