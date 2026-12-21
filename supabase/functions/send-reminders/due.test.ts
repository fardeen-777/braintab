import { describe, expect, it } from 'vitest';
import { dueMs, fmtTime, shouldSend } from './due';

describe('dueMs', () => {
  it('Dhaka is UTC+6', () => expect(new Date(dueMs('2026-12-21', '15:30:00', 'Asia/Dhaka')).toISOString()).toBe('2026-12-21T09:30:00.000Z'));
  it('handles daylight saving', () => {
    expect(new Date(dueMs('2026-07-01', '09:00', 'America/New_York')).toISOString()).toBe('2026-07-01T13:00:00.000Z');
    expect(new Date(dueMs('2026-12-01', '09:00', 'America/New_York')).toISOString()).toBe('2026-12-01T14:00:00.000Z');
  });
});
describe('shouldSend', () => {
  const due = Date.parse('2026-12-21T09:30:00Z');
  it('waits until the lead time', () => expect(shouldSend(due - 11 * 60_000, due, 10)).toBe(false));
  it('sends inside the window', () => { expect(shouldSend(due - 10 * 60_000, due, 10)).toBe(true); expect(shouldSend(due + 5 * 60_000, due, 0)).toBe(true); });
  it('stops after the grace period', () => expect(shouldSend(due + 16 * 60_000, due, 10)).toBe(false));
});
describe('fmtTime', () => { it('12-hour', () => { expect(fmtTime('00:05:00')).toBe('12:05 AM'); expect(fmtTime('15:30')).toBe('3:30 PM'); }); });
