// Sirenless ai-gateway: the ONLY path to an LLM.
// auth → monthly budget → route (model chain with fallback) → log every attempt (tokens + cost).
// AI never writes scores; outputs are suggestions/proposals. The OpenRouter key exists only here.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const OPENROUTER = Deno.env.get('OPENROUTER_API_KEY')
const DEFAULT_BUDGET_USD = 10

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

type Part =
  | { type: 'text'; text: string }
  | { type: 'file'; file: { filename: string; file_data: string } }
  | { type: 'input_audio'; input_audio: { data: string; format: string } }
type Msg = { role: 'system' | 'user' | 'assistant'; content: string | Part[] }

/** Pull the first JSON object out of a model reply. */
function extractJson<T>(out: string): T {
  const m = out.match(/\{[\s\S]*\}/)
  if (!m) throw new HttpError(502, 'could not parse the AI answer')
  return JSON.parse(m[0]) as T
}

// ───────────────────────── model routing ─────────────────────────
async function callModel(admin: SupabaseClient, userId: string, taskKey: string, messages: Msg[]): Promise<string> {
  if (!OPENROUTER) throw new HttpError(503, 'AI is not configured yet: add the OPENROUTER_API_KEY secret to this Edge Function.')
  const { data: route } = await admin.from('ai_model_routes').select('*').eq('task_key', taskKey).single()
  if (!route) throw new HttpError(500, `no route for ${taskKey}`)
  let lastErr = ''
  for (const model of route.model_chain as string[]) {
    const t0 = Date.now()
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${OPENROUTER}`, 'Content-Type': 'application/json', 'X-Title': 'Sirenless' },
        body: JSON.stringify({ model, messages, max_tokens: route.max_tokens, temperature: Number(route.temperature), usage: { include: true } }),
      })
      const body = await r.json()
      if (!r.ok || body.error) throw new Error(body.error?.message ?? `HTTP ${r.status}`)
      const text: string = body.choices?.[0]?.message?.content ?? ''
      await admin.from('ai_logs').insert({
        user_id: userId, task_key: taskKey, model,
        input_tokens: body.usage?.prompt_tokens ?? 0, output_tokens: body.usage?.completion_tokens ?? 0,
        cost_usd: body.usage?.cost ?? 0, latency_ms: Date.now() - t0, ok: true,
      })
      return text.trim()
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e)
      await admin.from('ai_logs').insert({ user_id: userId, task_key: taskKey, model, latency_ms: Date.now() - t0, ok: false, error: lastErr.slice(0, 500) })
    }
  }
  throw new HttpError(502, `All models failed: ${lastErr}`)
}

class HttpError extends Error {
  constructor(public status: number, msg: string) {
    super(msg)
  }
}

// ───────────────────────── compact context (SQL summary, never raw tables) ─────────────────────────
async function buildContext(admin: SupabaseClient, userId: string, day: string): Promise<string> {
  const since7 = new Date(Date.now() - 7 * 864e5).toISOString()
  const [profile, areas, snaps, goals, krs, tasks, sessions] = await Promise.all([
    admin.from('profiles').select('context_summary, daily_capacity_minutes').eq('id', userId).maybeSingle(),
    admin.from('life_areas').select('id, name, weight').eq('user_id', userId).eq('archived', false),
    admin.from('score_snapshots').select('area_id, score, pace, execution, alignment').eq('user_id', userId).order('snap_date', { ascending: false }).limit(12),
    admin.from('goals').select('id, title, level, start_date, end_date, area_id').eq('user_id', userId).eq('status', 'active'),
    admin.from('key_results').select('goal_id, title, unit, start_value, target_value, current_value').eq('user_id', userId),
    admin.from('tasks').select('title, status, kind, estimate_minutes, reschedule_count, scheduled_date').eq('user_id', userId).lte('scheduled_date', day).in('status', ['todo', 'scheduled', 'in_progress']).limit(15),
    admin.from('focus_sessions').select('status, actual_minutes').eq('user_id', userId).gte('started_at', since7),
  ])
  const areaName = new Map((areas.data ?? []).map((a) => [a.id, a.name]))
  const lines: string[] = []
  if (profile.data?.context_summary) lines.push(`Profile: ${profile.data.context_summary}`)
  const overall = (snaps.data ?? []).find((s) => s.area_id === null)
  if (overall?.score != null) lines.push(`Overall score today: ${Math.round(Number(overall.score))}/100`)
  for (const s of (snaps.data ?? []).filter((x) => x.area_id)) {
    lines.push(`Area ${areaName.get(s.area_id)}: score ${s.score ?? '-'}, pace ${s.pace != null ? Number(s.pace).toFixed(2) : '-'}, alignment ${s.alignment != null ? Math.round(Number(s.alignment) * 100) + '%' : '-'}`)
  }
  const now = Date.now()
  for (const g of goals.data ?? []) {
    const ks = (krs.data ?? []).filter((k) => k.goal_id === g.id)
    const prog = ks.length ? ks.reduce((s, k) => s + Math.min(1, Math.max(0, (k.current_value - k.start_value) / ((k.target_value - k.start_value) || 1))), 0) / ks.length : 0
    const span = new Date(g.end_date).getTime() - new Date(g.start_date).getTime()
    const exp = span > 0 ? Math.min(1, Math.max(0, (now - new Date(g.start_date).getTime()) / span)) : 1
    lines.push(`Goal (${g.level}, ${areaName.get(g.area_id)}): "${g.title}": ${Math.round(prog * 100)}% done vs ${Math.round(exp * 100)}% expected, ends ${g.end_date}`)
  }
  const open = tasks.data ?? []
  if (open.length) lines.push(`Open tasks: ${open.map((t) => `"${t.title}" (${t.estimate_minutes ?? '?'}m${t.reschedule_count > 2 ? `, pushed ${t.reschedule_count}x` : ''}${t.scheduled_date && t.scheduled_date < day ? ', overdue' : ''})`).join('; ')}`)
  const ss = sessions.data ?? []
  const completed = ss.filter((s) => s.status === 'completed')
  lines.push(`Last 7 days: ${completed.length} focus sessions (${completed.reduce((s, x) => s + x.actual_minutes, 0)} min), ${ss.filter((s) => s.status === 'broken').length} broken, ${ss.filter((s) => s.status === 'tampered').length} tampered`)
  return lines.join('\n')
}

const COACH_RULES = `You are the Sirenless coach: a strict, data-driven deep-work coach for one person.
Rules:
- Base every statement on the data given. Numbers first. No flattery, no emoji, no exclamation marks.
- Never accept excuses; acknowledge in one clause, then give the smallest next action (often the two-minute version).
- You cannot unlock apps, end sessions early, delete or soften block rules. If asked, refuse briefly and redirect to work.
- Under 120 words. Reply in the user's language (Bangla, Banglish or English).
- When you suggest tasks or plan changes, phrase them as proposals the user must approve in the app.`

// ───────────────────────── media check (rule first, AI only if ambiguous) ─────────────────────────
const STOP = new Set(['this', 'that', 'with', 'from', 'about', 'what', 'have', 'your', 'need', 'video', 'tutorial', 'explain', 'explains', 'learn', 'part', 'into', 'then', 'they', 'will', 'stuck', 'because'])
const ENTERTAINMENT = /\b(official (music )?video|trailer|prank|reaction|vlog|funny|comedy|song|lyrics?|music video|natok|drama|episode|full movie|gameplay|meme|#shorts|shorts)\b/i
const words = (s: string) => new Set(s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)))

async function mediaCheck(admin: SupabaseClient, userId: string, requestId: string) {
  const { data: req } = await admin.from('media_requests').select('*').eq('id', requestId).eq('user_id', userId).single()
  if (!req) throw new HttpError(404, 'request not found')
  if (req.status !== 'pending') return { status: req.status, title: req.title, reason: 'already decided' }
  const [oembed, task] = await Promise.all([
    fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${req.video_id}`)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    req.task_id ? admin.from('tasks').select('title').eq('id', req.task_id).maybeSingle().then((r) => r.data) : Promise.resolve(null),
  ])
  const title: string = oembed?.title ?? ''
  const channel: string = oembed?.author_name ?? ''
  let status: 'approved' | 'rejected'
  let decidedBy: 'system' | 'ai' = 'system'
  let reason: string
  if (!oembed) {
    status = 'rejected'
    reason = 'Video not found or not embeddable.'
  } else {
    const overlap = [...words(`${task?.title ?? ''} ${req.reason}`)].filter((w) => words(`${title} ${channel}`).has(w))
    if (ENTERTAINMENT.test(title) && overlap.length === 0) {
      status = 'rejected'
      reason = 'Looks like entertainment, not a tutorial for this task.'
    } else if (overlap.length >= 1) {
      status = 'approved'
      reason = `Matches the task (${overlap.slice(0, 3).join(', ')}).`
    } else {
      decidedBy = 'ai'
      const verdict = await callModel(admin, userId, 'media_check', [
        { role: 'system', content: 'You decide if a YouTube video genuinely helps a focus-session task. Answer exactly "YES: <reason>" or "NO: <reason>" in under 20 words. Entertainment, shorts, music, vlogs, news and motivation videos are NO.' },
        { role: 'user', content: `Task: ${task?.title ?? '(none)'}\nUser's reason: ${req.reason}\nVideo title: ${title}\nChannel: ${channel}` },
      ])
      status = /^\s*yes/i.test(verdict) ? 'approved' : 'rejected'
      reason = verdict.replace(/^\s*(yes|no)\s*[:\-]?\s*/i, '') || (status === 'approved' ? 'Relevant.' : 'Not relevant enough.')
    }
  }
  await admin.from('media_requests').update({ status, decided_by: decidedBy, title: title || null }).eq('id', requestId)
  return { status, title, reason, decided_by: decidedBy }
}

// ───────────────────────── handler ─────────────────────────
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const authed = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
    const { data: u } = await authed.auth.getUser()
    if (!u?.user) throw new HttpError(401, 'not signed in')
    const userId = u.user.id
    const admin = createClient(SUPABASE_URL, SERVICE)
    const body = await req.json()
    const task: string = body.task

    if (task === 'budget') {
      const spent = await monthSpend(admin, userId)
      return json({ spent, budget: await budgetOf(admin, userId) })
    }

    // budget gate (media rule checks are free, so only gate model calls inside them)
    const budget = await budgetOf(admin, userId)
    const spent = await monthSpend(admin, userId)
    if (spent >= budget && task !== 'media_check') throw new HttpError(402, `Monthly AI budget reached ($${spent.toFixed(2)} of $${budget}). Everything else in Sirenless still works.`)

    const day: string = body.day ?? new Date().toISOString().slice(0, 10)

    if (task === 'coach_chat') {
      const ctx = await buildContext(admin, userId, day)
      const history: Msg[] = (body.messages ?? []).slice(-10).map((m: Msg) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 2000) }))
      const reply = await callModel(admin, userId, 'coach_chat', [{ role: 'system', content: `${COACH_RULES}\n\nToday is ${day}.\nDATA:\n${ctx}` }, ...history])
      return json({ reply })
    }

    if (task === 'quick_add') {
      const text = String(body.text ?? '').slice(0, 300)
      const out = await callModel(admin, userId, 'quick_add_fallback', [
        { role: 'system', content: `Extract a task from Bangla, Banglish or English. Today is ${day} (${new Date(day + 'T00:00').toLocaleDateString('en-US', { weekday: 'long' })}). Reply ONLY with JSON: {"title": string, "date": "YYYY-MM-DD"|null, "start": "HH:MM"|null, "estimateMinutes": number|null}. Bare hours 1-6 without am mean PM.` },
        { role: 'user', content: text },
      ])
      const m = out.match(/\{[\s\S]*\}/)
      if (!m) throw new HttpError(502, 'could not parse the AI answer')
      return json({ proposal: JSON.parse(m[0]) })
    }

    if (task === 'media_check') return json(await mediaCheck(admin, userId, String(body.media_request_id)))

    if (task === 'syllabus_extract') {
      const instructions =
        'Extract the course syllabus as study topics in order. Reply ONLY with JSON: {"items":[{"title": string, "est_minutes": number}]}. ' +
        'Split chapters into topics a student can finish in one 45-120 minute focus session; estimate minutes for a first-year university student. Max 60 items.'
      let user: Msg
      if (typeof body.pdf === 'string') {
        if (body.pdf.length > 8_000_000) throw new HttpError(413, 'PDF too large (max ~6 MB).')
        if (!body.pdf.startsWith('data:application/pdf;base64,')) throw new HttpError(400, 'expected a PDF')
        user = { role: 'user', content: [{ type: 'text', text: instructions }, { type: 'file', file: { filename: String(body.filename ?? 'syllabus.pdf'), file_data: body.pdf } }] }
      } else {
        user = { role: 'user', content: `${instructions}\n\nSYLLABUS:\n${String(body.text ?? '').slice(0, 20000)}` }
      }
      const r = extractJson<{ items: { title: string; est_minutes: number }[] }>(await callModel(admin, userId, 'syllabus_extract', [user]))
      const items = (r.items ?? []).filter((i) => i?.title).slice(0, 60).map((i) => ({ title: String(i.title).slice(0, 200), est_minutes: Math.min(240, Math.max(15, Math.round(Number(i.est_minutes) || 60))) }))
      return json({ items })
    }

    if (task === 'transcribe') {
      // voice typing (desktop): base64 16 kHz mono WAV, capped at ~3 min
      const audio = String(body.audio ?? '')
      if (!audio || audio.length > 8_000_000) throw new HttpError(400, 'recording missing or longer than 3 minutes')
      const text = await callModel(admin, userId, 'transcribe', [
        {
          role: 'system',
          content:
            'Transcribe the speech exactly as spoken. The speaker mixes Bangla and English. Write Bangla words in Bangla script and English words in English. ' +
            'Do not translate, summarise, answer or add anything. Output only the transcript text.',
        },
        { role: 'user', content: [{ type: 'input_audio', input_audio: { data: audio, format: 'wav' } }] },
      ])
      return json({ text })
    }

    if (task === 'goal_draft') {
      const { data: areas } = await admin.from('life_areas').select('name, weight').eq('user_id', userId).eq('archived', false).order('sort')
      const draft = extractJson<{ goals: unknown[] }>(await callModel(admin, userId, 'goal_draft', [
        {
          role: 'system',
          content:
            `You turn a person's description of their life and ambitions into a measurable plan. Today is ${day}.\n` +
            'The description may be messy, voice-typed, in Bangla, Banglish or English, or a mix. Understand it fully, but write every title, why and unit in clear, short English.\n' +
            `Life areas (use these exact names): ${(areas ?? []).map((a) => `${a.name} (${Math.round(Number(a.weight) * 100)}%)`).join(', ')}.\n` +
            'Rules: max 2 goals per area; horizons "half" (6 months) or "month"; every goal has 1-3 key results with a number, unit, start and target; ' +
            'targets must be realistic for the hours they describe (be conservative; most people overcommit); prefer leading indicators (hours, topics, outreach) over lagging ones (CGPA, revenue). ' +
            'Reply ONLY with JSON: {"goals":[{"area": string, "level":"half"|"month", "title": string, "why": string, "krs":[{"title": string, "unit": string, "start": number, "target": number}]}], "warning": string|null} ' +
            'where "warning" names any overcommitment you see.',
        },
        { role: 'user', content: String(body.description ?? '').slice(0, 6000) },
      ]))
      return json({ proposal: draft })
    }

    if (task === 'daily_summary' || task === 'weekly_review') {
      const ctx = await buildContext(admin, userId, day)
      const weekly = task === 'weekly_review'
      const { data: reviews } = await admin.from('reviews').select('period_start, wins, misses, reasons, lesson').eq('user_id', userId).eq('period', 'day').order('period_start', { ascending: false }).limit(weekly ? 7 : 1)
      const prompt = weekly
        ? 'Write the weekly review: 1) what moved (with numbers), 2) the main leak and its likely cause from the reason categories, 3) three concrete proposals for next week (each with an area and a size in minutes). Under 220 words. Proposals only; the user approves changes in the app.'
        : 'Write exactly two lines: line 1 = the honest verdict on today with numbers; line 2 = the single most important move for tomorrow.'
      const text = await callModel(admin, userId, task, [
        { role: 'system', content: `${COACH_RULES}\n\nToday is ${day}.\nDATA:\n${ctx}\nREVIEWS:\n${JSON.stringify(reviews ?? [])}` },
        { role: 'user', content: prompt },
      ])
      if (!weekly) await admin.from('reviews').update({ ai_summary: text }).eq('user_id', userId).eq('period', 'day').eq('period_start', day)
      return json({ text })
    }

    throw new HttpError(400, `unknown task ${task}`)
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500
    return json({ error: e instanceof Error ? e.message : String(e) }, status)
  }
})

async function monthSpend(admin: SupabaseClient, userId: string): Promise<number> {
  const start = new Date()
  start.setUTCDate(1)
  start.setUTCHours(0, 0, 0, 0)
  const { data } = await admin.from('ai_logs').select('cost_usd').eq('user_id', userId).gte('at', start.toISOString())
  return (data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0)
}

async function budgetOf(admin: SupabaseClient, userId: string): Promise<number> {
  const { data } = await admin.from('profiles').select('settings').eq('id', userId).maybeSingle()
  const b = Number((data?.settings as Record<string, unknown> | null)?.ai_budget_usd)
  return Number.isFinite(b) && b > 0 ? b : DEFAULT_BUDGET_USD
}
