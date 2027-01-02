import { describe, expect, it } from 'vitest';
import { filterSettingsNav, SETTINGS_NAV_ITEMS } from './logic';

describe('settings navigation filter', () => {
  it('returns all real sections when query is empty', () => {
    expect(filterSettingsNav(SETTINGS_NAV_ITEMS, '')).toHaveLength(SETTINGS_NAV_ITEMS.length);
  });

  it('filters sections by label, group, or keywords case-insensitively', () => {
    expect(filterSettingsNav(SETTINGS_NAV_ITEMS, 'mcp').map((i) => i.id)).toEqual(['mcp']);
    expect(filterSettingsNav(SETTINGS_NAV_ITEMS, '记忆').map((i) => i.id)).toEqual(['memory']);
    expect(filterSettingsNav(SETTINGS_NAV_ITEMS, '浅色').map((i) => i.id)).toEqual(['general']);
    expect(filterSettingsNav(SETTINGS_NAV_ITEMS, 'nonexistent')).toEqual([]);
  });
});
