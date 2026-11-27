import { describe, expect, it } from 'vitest';
import { MAX_NAME_LENGTH, cleanName, resolveNames, savedNameList, withName } from './playerNames.ts';

describe('player names', () => {
  it('tidies whitespace and caps the length', () => {
    expect(cleanName('  Ada   Lovelace ')).toBe('Ada Lovelace');
    expect(cleanName('x'.repeat(50))).toHaveLength(MAX_NAME_LENGTH);
    expect(cleanName('   ')).toBe('');
  });

  it('falls back to "Player N" for missing, blank or unreadable names', () => {
    expect(resolveNames(['Ada', '  '], 3)).toEqual(['Ada', 'Player 2', 'Player 3']);
    expect(resolveNames(null, 2)).toEqual(['Player 1', 'Player 2']);
    expect(resolveNames({ not: 'a list' }, 2)).toEqual(['Player 1', 'Player 2']);
    expect(resolveNames([42, 'Bo'], 2)).toEqual(['Player 1', 'Bo']);
  });

  it('keeps the typed names, blank where none, for form fields', () => {
    expect(savedNameList(['Ada'], 2)).toEqual(['Ada', '']);
    expect(savedNameList(null, 2)).toEqual(['', '']);
  });

  it('renames one seat without touching the others, and blank resets it', () => {
    expect(withName(['Ada', 'Bo'], 2, 1, ' Cy ')).toEqual(['Ada', 'Cy']);
    expect(withName(null, 2, 0, 'Ada')).toEqual(['Ada', '']);
    expect(withName(['Ada', 'Bo'], 2, 0, '')).toEqual(['', 'Bo']);
    expect(withName(['Ada'], 2, 3, 'Di')).toEqual(['Ada', '', '', 'Di']);
  });
});
