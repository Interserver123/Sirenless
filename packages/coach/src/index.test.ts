import { describe, expect, it } from 'vitest';
import { costFraming, neverMissTwice } from './index';

describe('neverMissTwice', () => {
  it('is silent with no misses', () => expect(neverMissTwice('DSA', 0)).toBeNull());
  it('warns on first miss', () => expect(neverMissTwice('DSA', 1)?.level).toBe('warn'));
  it('alerts on second consecutive miss', () => expect(neverMissTwice('DSA', 2)?.level).toBe('alert'));
});

describe('costFraming', () => {
  it('converts minutes to units', () => {
    expect(costFraming(45, 'physics chapters', 45)?.text).toContain('1 physics chapters');
  });
  it('ignores zero', () => expect(costFraming(0, 'x', 10)).toBeNull());
});
