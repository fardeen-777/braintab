import { describe, expect, it } from 'vitest';
import { viewOf } from './views';
import { appToday, addDays, formatDay } from './dates';
import type { Task } from './types';

const base: Task = {
  id: '1', title: 't', notes: null, kind: 'one_off', effort: 'S', do_date: null, deadline: null,
  is_continuing: false, carry_count: 0, status: 'open', created_at: '2026-12-20T00:00:00Z', completed_at: null, deleted_at: null,
};
const today = '2026-12-20';
const t = (p: Partial<Task>) => ({ ...base, ...p });

describe('viewOf', () => {
  it('done is completed even if overdue', () => expect(viewOf(t({ status: 'done', deadline: '2026-12-01' }), today)).toBe('completed'));
  it('dropped has no view', () => expect(viewOf(t({ status: 'dropped' }), today)).toBeNull());
  it('past deadline is overdue, beating current', () => expect(viewOf(t({ deadline: '2026-12-19', do_date: today }), today)).toBe('overdue'));
  it('deadline today is not overdue', () => expect(viewOf(t({ deadline: today }), today)).toBe('future'));
  it('do date today is current', () => expect(viewOf(t({ do_date: today }), today)).toBe('current'));
  it('past do date (carried) is current', () => expect(viewOf(t({ do_date: '2026-12-18' }), today)).toBe('current'));
  it('continuing is current', () => expect(viewOf(t({ is_continuing: true, do_date: '2027-01-30' }), today)).toBe('current'));
  it('do date in 7 days is pending', () => expect(viewOf(t({ do_date: '2026-12-27' }), today)).toBe('pending'));
  it('do date in 8 days is future', () => expect(viewOf(t({ do_date: '2026-12-28' }), today)).toBe('future'));
  it('no dates is future', () => expect(viewOf(t({}), today)).toBe('future'));
});

describe('dates', () => {
  it('day starts at 4 AM', () => {
    expect(appToday(4, new Date(2026, 11, 20, 3, 30))).toBe('2026-12-19');
    expect(appToday(4, new Date(2026, 11, 20, 4, 0))).toBe('2026-12-20');
  });
  it('adds days across month end', () => expect(addDays('2026-12-30', 3)).toBe('2027-01-02'));
  it('formats with day name', () => expect(formatDay('2026-12-20')).toBe('Sun 20 Dec'));
});
