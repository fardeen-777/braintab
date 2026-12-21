import { describe, expect, it } from 'vitest';
import { candidatesFor, pickCategory } from './imageClass';

const cands = candidatesFor(['Shopping', 'Food', 'Travel', 'Other', 'Watches']);
const label = (name: string) => cands.find((c) => c.name === name)!.prompt;

describe('candidatesFor', () => {
  it('skips Other and gives custom categories a prompt from their name', () => {
    expect(cands.map((c) => c.name)).toEqual(['Shopping', 'Food', 'Travel', 'Watches']);
    expect(label('Watches')).toBe('something about watches');
  });
});

describe('pickCategory', () => {
  it('picks a clear winner', () => {
    expect(pickCategory([{ label: label('Shopping'), score: 0.7 }, { label: label('Food'), score: 0.2 }], cands)).toBe('Shopping');
  });
  it('returns null when the top score is low', () => {
    expect(pickCategory([{ label: label('Shopping'), score: 0.3 }, { label: label('Food'), score: 0.2 }], cands)).toBeNull();
  });
  it('returns null when two are close', () => {
    expect(pickCategory([{ label: label('Shopping'), score: 0.45 }, { label: label('Food'), score: 0.4 }], cands)).toBeNull();
  });
  it('returns null for no scores', () => expect(pickCategory([], cands)).toBeNull());
});
