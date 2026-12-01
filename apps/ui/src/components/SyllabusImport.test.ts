import { describe, expect, it } from 'vitest'
import { parseSyllabusLines } from './SyllabusImport'

describe('parseSyllabusLines', () => {
  it('reads "title | minutes" and defaults to 60', () => {
    expect(parseSyllabusLines('Kinematics | 90\nNewton laws\n\n')).toEqual([
      { title: 'Kinematics', est_minutes: 90 },
      { title: 'Newton laws', est_minutes: 60 },
    ])
  })
  it('strips numbering and accepts other separators', () => {
    expect(parseSyllabusLines('1. Vectors - 45 min\n2) Work & energy, 120')).toEqual([
      { title: 'Vectors', est_minutes: 45 },
      { title: 'Work & energy', est_minutes: 120 },
    ])
  })
})
