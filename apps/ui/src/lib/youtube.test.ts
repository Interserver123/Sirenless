import { describe, expect, it } from 'vitest'
import { parseVideoId } from './youtube'

describe('parseVideoId', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtube.com/watch?t=10&v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/live/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ])('accepts %s', (url, id) => expect(parseVideoId(url)).toEqual({ id }))

  it('refuses shorts', () => expect(parseVideoId('https://youtube.com/shorts/dQw4w9WgXcQ')).toHaveProperty('error'))
  it('refuses non-youtube links', () => expect(parseVideoId('https://facebook.com/watch?v=dQw4w9WgXcQ')).toHaveProperty('error'))
  it('refuses the homepage feed', () => expect(parseVideoId('https://www.youtube.com/')).toHaveProperty('error'))
})
