import { describe, expect, it } from 'vitest';
import { bucketStart, outcomeOf, recentBuckets, statsFor } from './progress';
import type { Task } from './types';

const t = (o: Partial<Task>): Task => ({
  id: 'x', title: 't', notes: null, kind: 'one_off', effort: 'small', do_date: null, deadline: null, is_continuing: false,
  carry_count: 0, status: 'open', created_at: '2026-12-01T00:00:00Z', completed_at: null, deleted_at: null, ...o,
} as Task);

describe('outcomeOf', () => {
  const today = '2026-12-27';
  it('done on its day is on time, a day later is late', () => {
    expect(outcomeOf(t({ do_date: '2026-12-26', status: 'done', completed_at: '2026-12-26T10:00:00' }), today)).toBe('onTime');
    expect(outcomeOf(t({ do_date: '2026-12-25', status: 'done', completed_at: '2026-12-26T10:00:00' }), today)).toBe('late');
  });
  it('a deadline beats the do date', () => {
    expect(outcomeOf(t({ do_date: '2026-12-24', deadline: '2026-12-26', status: 'done', completed_at: '2026-12-26T10:00:00' }), today)).toBe('onTime');
  });
  it('open past due is missed, open today or later is pending', () => {
    expect(outcomeOf(t({ do_date: '2026-12-26' }), today)).toBe('missed');
    expect(outcomeOf(t({ do_date: today }), today)).toBe('pending');
  });
  it('ignores dropped, deleted and undated tasks', () => {
    expect(outcomeOf(t({ do_date: today, status: 'dropped' }), today)).toBeNull();
    expect(outcomeOf(t({ do_date: today, deleted_at: '2026-12-27T00:00:00Z' }), today)).toBeNull();
    expect(outcomeOf(t({}), today)).toBeNull();
  });
  it('the day starts at 4 AM, so a 2 AM finish counts for the day before', () => {
    expect(outcomeOf(t({ do_date: '2026-12-25', status: 'done', completed_at: '2026-12-26T02:00:00' }), today)).toBe('onTime');
  });
});

describe('buckets', () => {
  it('week starts on the profile day (Saturday by default), month on the 1st', () => {
    expect(bucketStart('week', '2026-12-27')).toBe('2026-12-26');
    expect(bucketStart('month', '2026-12-27')).toBe('2026-12-01');
  });
  it('recentBuckets ends with the current bucket and crosses year ends', () => {
    expect(recentBuckets('day', '2026-12-27', 3)).toEqual(['2026-12-25', '2026-12-26', '2026-12-27']);
    expect(recentBuckets('month', '2026-01-15', 3)).toEqual(['2025-11-01', '2025-12-01', '2026-01-01']);
  });
});

describe('statsFor', () => {
  it('rate = on time ÷ settled (pending tasks are not counted against you)', () => {
    const today = '2026-12-27';
    const tasks = [
      t({ id: 'a', do_date: today, status: 'done', completed_at: '2026-12-27T09:00:00' }),
      t({ id: 'b', do_date: today }),
      t({ id: 'c', do_date: '2026-12-26', status: 'done', completed_at: '2026-12-27T09:00:00' }),
      t({ id: 'd', do_date: '2026-12-25' }),
    ];
    const week = statsFor(tasks, 'week', '2026-12-26', today);
    expect(week).toMatchObject({ total: 3, onTime: 1, late: 1, missed: 0, pending: 1, rate: 50 });
    expect(statsFor(tasks, 'day', today, today)).toMatchObject({ total: 2, onTime: 1, pending: 1, rate: 100 });
  });
});
