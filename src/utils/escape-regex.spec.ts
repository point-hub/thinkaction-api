import { describe, expect, it } from 'bun:test';

import { escapeRegex } from './escape-regex';

describe('escapeRegex', () => {
  it('escapes regex metacharacters including dots', () => {
    const raw = 'helmi.cest*+?^${}()|[]\\';
    const escaped = escapeRegex(raw);
    expect(escaped).toBe('helmi\\.cest\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\');
  });

  it('prevents dot usernames from matching unrelated characters', () => {
    const regex = new RegExp(escapeRegex('helmi.cest'), 'i');
    expect(regex.test('helmi.cest')).toBe(true);
    expect(regex.test('helmiXcest')).toBe(false);
    expect(regex.test('helmi_cest')).toBe(false);
  });
});
