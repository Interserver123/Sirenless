/** Extract an 11-char YouTube video id. Shorts are refused: they're the siren, not a tutorial. */
export function parseVideoId(url: string): { id: string } | { error: string } {
  const u = url.trim()
  if (/youtube\.com\/shorts\//i.test(u)) return { error: 'Shorts are never tutorials. Request a full video.' }
  const m =
    u.match(/youtu\.be\/([\w-]{11})/i) ??
    u.match(/youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/)([\w-]{11})/i)
  return m?.[1] ? { id: m[1] } : { error: 'Paste a YouTube video link (youtube.com/watch?v=… or youtu.be/…).' }
}
