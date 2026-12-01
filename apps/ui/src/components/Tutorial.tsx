import { useState, type FormEvent } from 'react'
import { uid } from '../lib/data'
import { supabase } from '../lib/supabase'
import { friendly, must } from '../lib/useLoad'
import { parseVideoId } from '../lib/youtube'
import { Button, Card, ErrorText, Field, Input } from './ui'

/**
 * Tutorial request during a session. The browser stays blocked; the approved video plays here,
 * with no feed, no recommendations and no autoplay. (Phase 5 adds an AI relevance check.)
 */
export function TutorialRequest({ sessionId, taskId }: { sessionId: string; taskId: string | null }) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [reason, setReason] = useState('')
  const [video, setVideo] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  async function request(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    const parsed = parseVideoId(url)
    if ('error' in parsed) return setErr(parsed.error)
    if (reason.trim().length < 20) return setErr('Explain in at least 20 characters how this video moves the current task forward.')
    try {
      must(
        await supabase.from('media_requests').insert({
          user_id: await uid(), session_id: sessionId, task_id: taskId, url: url.trim(), video_id: parsed.id,
          reason: reason.trim(), status: 'approved', decided_by: 'system',
        }),
      )
      setVideo(parsed.id)
    } catch (x) {
      setErr(friendly((x as Error).message))
    }
  }

  if (video) {
    return (
      <Card className="space-y-3 text-left">
        <div className="flex items-center justify-between text-xs text-mist">
          <span>Approved tutorial · logged to this session</span>
          <button className="hover:text-foam" onClick={() => { setVideo(null); setUrl(''); setReason('') }}>Close video</button>
        </div>
        <div className="aspect-video overflow-hidden rounded-[var(--radius-control)] bg-ink">
          <iframe
            className="h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${video}?rel=0&modestbranding=1&playsinline=1`}
            title="Approved tutorial"
            allow="encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      </Card>
    )
  }

  if (!open) {
    return <button onClick={() => setOpen(true)} className="text-xs text-tide hover:underline">Need a YouTube tutorial for this task?</button>
  }

  return (
    <Card className="text-left">
      <form onSubmit={request} className="space-y-3">
        <Field label="Video link"><Input required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" /></Field>
        <Field label="Why does this task need it? (20+ characters)">
          <Input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explains Newton's 2nd law derivation I'm stuck on in ch 4" />
        </Field>
        <div className="flex gap-2">
          <Button>Request</Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        </div>
        <ErrorText msg={err} />
      </form>
    </Card>
  )
}
