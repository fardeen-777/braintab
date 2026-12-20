import { describe, expect, it } from 'vitest';
import { toCsv, timelineCsv } from './exportCsv';
import type { AppData } from './types';

describe('toCsv', () => {
  it('escapes commas, quotes and newlines, and starts with a BOM', () => {
    const out = toCsv(['a', 'b'], [['x,y', 'say "hi"\nnow'], [null, 3]]);
    expect(out.startsWith('\ufeff')).toBe(true);
    expect(out).toContain('"x,y","say ""hi""\nnow"');
    expect(out.endsWith(',3')).toBe(true);
  });
});

describe('timelineCsv', () => {
  it('lists created and done events in time order', () => {
    const d = { profile: null, ideas: [], goals: [], ideaGoals: [], taskGoals: [], tasks: [{
      id: '1', title: 'Pay bill', notes: null, kind: 'one_off', effort: 'S', do_date: '2026-12-20', deadline: null, is_continuing: false,
      carry_count: 0, status: 'done', created_at: '2026-12-19T05:00:00Z', completed_at: '2026-12-20T05:00:00Z', deleted_at: null,
    }] } as AppData;
    const out = timelineCsv(d, { entries: [], items: [], files: [] });
    expect(out.indexOf('Task created')).toBeLessThan(out.indexOf('Task done'));
  });
});
