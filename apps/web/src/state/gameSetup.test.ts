import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAYER_COUNT, parsePlayerCount } from './gameSetup.ts';

describe('parsePlayerCount', () => {
  it('accepts 2, 3 and 4', () => {
    expect(parsePlayerCount('2')).toBe(2);
    expect(parsePlayerCount('3')).toBe(3);
    expect(parsePlayerCount('4')).toBe(4);
  });

  it('falls back to the default when missing or out of range', () => {
    expect(DEFAULT_PLAYER_COUNT).toBe(2);
    for (const raw of [null, '', '1', '5', '2.5', 'abc', '-3']) {
      expect(parsePlayerCount(raw)).toBe(DEFAULT_PLAYER_COUNT);
    }
  });
});
