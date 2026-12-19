import { describe, expect, it } from 'vitest';
import { formatTime, fromMinutes, layoutDay, timeRange, toMinutes, weekOf } from './calendar';
import type { Task } from './types';

const t = (id: string, start: string | null, dur: number | null = null): Task => ({
  id, title: id, notes: null, kind: 'one_off', effort: 'S', do_date: '2026-12-20', deadline: null,
  is_continuing: false, carry_count: 0, status: 'open', created_at: '', completed_at: null, deleted_at: null,
  start_time: start, duration_min: dur,
});

describe('time helpers', () => {
  it('parses postgres time', () => expect(toMinutes('09:30:00')).toBe(570));
  it('formats minutes', () => expect(fromMinutes(570)).toBe('09:30'));
  it('formats 12-hour', () => {
    expect(formatTime('00:00')).toBe('12 AM');
    expect(formatTime('12:15')).toBe('12:15 PM');
    expect(formatTime('17:00:00')).toBe('5 PM');
  });
  it('builds a range with default 60 min', () => expect(timeRange(t('a', '09:00'))).toBe('9 AM–10 AM'));
  it('no range without time', () => expect(timeRange(t('a', null))).toBeNull());
});

describe('layoutDay', () => {
  it('skips untimed tasks', () => expect(layoutDay([t('a', null)])).toHaveLength(0));
  it('separate tasks get full width', () => {
    const b = layoutDay([t('a', '09:00', 60), t('b', '10:00', 30)]);
    expect(b.map((x) => [x.task.id, x.col, x.cols])).toEqual([['a', 0, 1], ['b', 0, 1]]);
  });
  it('overlapping tasks share width', () => {
    const b = layoutDay([t('a', '09:00', 90), t('b', '09:30', 60), t('c', '11:00', 30)]);
    expect(b.map((x) => [x.task.id, x.col, x.cols])).toEqual([['a', 0, 2], ['b', 1, 2], ['c', 0, 1]]);
  });
  it('reuses a freed column inside a group', () => {
    const b = layoutDay([t('a', '09:00', 120), t('b', '09:00', 30), t('c', '09:45', 30)]);
    expect(b.map((x) => [x.task.id, x.col, x.cols])).toEqual([['a', 0, 2], ['b', 1, 2], ['c', 1, 2]]);
  });
});

describe('weekOf', () => {
  it('starts on Saturday', () => {
    const w = weekOf('2026-12-20'); // Sunday
    expect(w[0]).toBe('2026-12-19');
    expect(w[6]).toBe('2026-12-25');
  });
});
