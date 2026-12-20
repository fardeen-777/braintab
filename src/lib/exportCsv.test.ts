import { describe, expect, it } from 'vitest';
import { everythingCsv, toCsv } from './exportCsv';
import type { AppData } from './types';

describe('toCsv', () => {
  it('escapes commas, quotes and newlines, and starts with a BOM', () => {
    const out = toCsv(['a', 'b'], [['x,y', 'say "hi"\nnow'], [null, 3]]);
    expect(out.startsWith('\ufeff')).toBe(true);
    expect(out).toContain('"x,y","say ""hi""\nnow"');
    expect(out.endsWith(',3')).toBe(true);
  });
});

describe('everythingCsv', () => {
  const d = {
    profile: null,
    ideas: [{ id: 'i1', title: 'Podcast', notes: 'weekly', status: 'active', created_at: '2026-12-01T05:00:00Z', realized_at: null }],
    goals: [{ id: 'g1', parent_id: null, title: 'Launch show', why: 'share ideas', deadline: '2027-01-31', status: 'active', created_at: '2026-12-02T05:00:00Z', done_at: null }],
    ideaGoals: [{ idea_id: 'i1', goal_id: 'g1' }],
    taskGoals: [{ task_id: 't1', goal_id: 'g1' }],
    tasks: [{ id: 't1', title: 'Buy mic', notes: null, kind: 'one_off', effort: 'S', do_date: '2026-12-20', deadline: null, is_continuing: false,
      carry_count: 0, status: 'done', created_at: '2026-12-19T05:00:00Z', completed_at: '2026-12-20T05:00:00Z', deleted_at: null }],
  } as AppData;
  const out = everythingCsv(d, { entries: [], items: [], files: [] }, '9.9.9');
  it('has a META row, one row per record, and links tasks to goals', () => {
    const lines = out.split('\r\n');
    expect(lines[1].startsWith('META')).toBe(true);
    expect(out).toContain('GOAL,Launch show,active');
    expect(out).toContain('TASK,Buy mic,done,Launch show');
    expect(out).toContain('tasks_done=1/1');
    expect(out).toContain('app_version=9.9.9');
  });
});
