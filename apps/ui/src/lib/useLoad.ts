import { useCallback, useEffect, useState } from 'react'

/** Minimal async loader: { data, error, loading, reload }. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const run = useCallback(fn, deps)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      setData(await run())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [run])

  useEffect(() => {
    void reload()
  }, [reload])

  return { data, error, loading, reload }
}

/** Throw Supabase errors so useLoad / try-catch can surface them. */
type Res = { data: unknown; error: { message: string } | null }

/** For list / single / insert queries: data is non-null once the error is ruled out. */
export function must<R extends Res>(res: R): Exclude<R['data'], null> {
  if (res.error) throw new Error(res.error.message)
  return res.data as Exclude<R['data'], null>
}

/** For maybeSingle(): row or null. */
export function maybe<R extends Res>(res: R): R['data'] {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

/** Turn DB trigger errors into friendly text. */
export function friendly(msg: string): string {
  const pow = msg.match(/requires (\d+) focus minutes, has (\d+)/)
  if (pow) return `Proof of work: this task needs ${pow[1]} focus minutes. You have ${pow[2]}. Run a focus session first.`
  if (msg.includes('3-minute')) return 'Emergency exit: wait 3 minutes after requesting before you can leave.'
  if (msg.includes('frozen')) return 'Block rules are frozen during a focus session.'
  return msg
}
