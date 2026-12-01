import { describe, expect, it } from 'vitest';
import { dailyCapacity, requiredDailyMinutes, spreadSessions } from './index';

const h = (x: number) => x * 60;

describe('dailyCapacity', () => {
  it('applies 80% buffer to free time', () => {
    expect(dailyCapacity(h(7), h(23), [])).toBe(Math.floor(h(16) * 0.8));
  });
  it('subtracts fixed blocks and merges overlaps', () => {
    const fixed = [
      { start: h(9), end: h(12) },
      { start: h(11), end: h(13) }, // overlaps → busy 9–13 = 4h
    ];
    expect(dailyCapacity(h(7), h(23), fixed)).toBe(Math.floor(h(12) * 0.8));
  });
  it('clips blocks outside the day', () => {
    expect(dailyCapacity(h(7), h(23), [{ start: h(5), end: h(8) }])).toBe(Math.floor(h(15) * 0.8));
  });
  it('returns 0 for an invalid day', () => {
    expect(dailyCapacity(h(23), h(7), [])).toBe(0);
  });
});

describe('spreadSessions', () => {
  it('keeps sessions non-adjacent for up to 3 per week', () => {
    for (const n of [1, 2, 3]) {
      const days = spreadSessions(n);
      expect(days).toHaveLength(n);
      for (let i = 1; i < days.length; i++) expect(days[i]! - days[i - 1]!).toBeGreaterThanOrEqual(2);
    }
  });
  it('handles 0 and >7', () => {
    expect(spreadSessions(0)).toEqual([]);
    expect(spreadSessions(9)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe('requiredDailyMinutes', () => {
  it('divides remaining work over days left', () => {
    expect(requiredDailyMinutes(600, 4)).toBe(150);
  });
  it('flags impossible deadlines', () => {
    expect(requiredDailyMinutes(60, 0)).toBe(Infinity);
    expect(requiredDailyMinutes(0, 0)).toBe(0);
  });
});
