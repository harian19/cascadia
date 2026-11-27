import { describe, expect, it } from 'vitest';
import { gameTitle } from './index.ts';

describe('gameTitle', () => {
  it('mentions two players', () => {
    expect(gameTitle()).toBe('Cascadia (2-player)');
  });
});
