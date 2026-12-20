import { describe, expect, it } from 'vitest';
import { keywordCategory, learnedCategory, suggestCategory, type HistoryItem } from './categories';

const h = (category: string, title: string, url?: string): HistoryItem => ({ category, parts: { title, url } });

describe('keywordCategory', () => {
  it('matches known words', () => expect(keywordCategory({ title: 'Python tutorial for beginners' })).toBe('Learning'));
  it('returns null when nothing matches', () => expect(keywordCategory({ title: 'xyzzy' })).toBeNull());
});

describe('learnedCategory', () => {
  const history = [
    h('Football', 'Premier league fixtures', 'https://fotmob.com/fixtures'),
    h('Football', 'Transfer news league table', 'https://fotmob.com/news'),
    h('Football', 'Club squad tactics', 'https://fotmob.com/club'),
    h('Shopping', 'Running shoes sale', 'https://daraz.com.bd/shoes'),
  ];
  it('uses the words and sites you filed before', () => {
    expect(learnedCategory({ title: 'Tonight league fixtures', url: 'https://fotmob.com/x' }, history)).toBe('Football');
  });
  it('needs enough history', () => expect(learnedCategory({ title: 'league' }, history.slice(0, 2))).toBeNull());
  it('stays quiet for unknown words', () => expect(learnedCategory({ title: 'quantum' }, history)).toBeNull());
  it('learned beats keywords, keywords fill the gaps', () => {
    expect(suggestCategory({ title: 'league fixtures app' }, history)).toBe('Football');
    expect(suggestCategory({ title: 'cheap laptop price' }, history)).toBe('Shopping');
  });
});
