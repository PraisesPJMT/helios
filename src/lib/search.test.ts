import { describe, expect, it } from 'vitest';
import { findPages } from './browser-bookmarks';
import { KNOWN_AI_LINKS, KNOWN_ENGINES } from './lists';
import { askable, codeProblem, queryUrl, readQuery } from './search';
import { readSuggestions } from './suggest';

const pick = (code: string) => KNOWN_ENGINES.find((e) => e.code === code)!;
const engines = ['g', 'd', 'gh', 'npm'].map(pick);
const ai = (name: string) => KNOWN_AI_LINKS.find((a) => a.name === name)!;

describe('reading a search', () => {
  it('uses the top engine, or the one picked', () => {
    expect(readQuery('postgres index', engines)).toEqual({ engine: pick('g'), words: 'postgres index' });
    expect(readQuery('postgres', engines, pick('d')).engine).toBe(pick('d'));
  });
  it('follows a short code', () => {
    expect(readQuery('gh react', engines)).toEqual({ engine: pick('gh'), words: 'react' });
    expect(readQuery('GH react', engines, pick('d')).engine).toBe(pick('gh'));
    expect(queryUrl(readQuery('gh react hooks', engines))).toBe('https://github.com/search?q=react%20hooks');
  });
  it('needs the space, so "gh" and "ghost" are plain searches', () => {
    expect(readQuery('gh', engines)).toEqual({ engine: pick('g'), words: 'gh' });
    expect(readQuery('ghost town', engines).engine).toBe(pick('g'));
  });
  it('asks the assistant after "ai "', () => {
    const asked = readQuery('ai why is the sky blue?', engines, undefined, ai('Claude'));
    expect(queryUrl(asked)).toBe('https://claude.ai/new?q=why%20is%20the%20sky%20blue%3F');
    expect(readQuery('ai news', engines).words).toBe('ai news');
  });
  it('skips assistants that take no question in the address', () => {
    expect(askable([ai('Gemini'), ai('ChatGPT')])?.name).toBe('ChatGPT');
    expect(askable([ai('Gemini')])).toBeUndefined();
  });
  it('goes nowhere without words or an engine', () => {
    expect(queryUrl(readQuery('  ', engines))).toBeNull();
    expect(queryUrl(readQuery('gh ', engines))).toBeNull();
    expect(queryUrl(readQuery('hello', []))).toBeNull();
  });
});

describe('short codes', () => {
  it('must be free, one word, and not "ai"', () => {
    expect(codeProblem('b', engines)).toBeNull();
    expect(codeProblem('G', engines)).toContain('Google');
    expect(codeProblem('AI', engines)).toContain('assistant');
    expect(codeProblem('a b', engines)).toContain('spaces');
    expect(codeProblem('', engines)).not.toBeNull();
  });
});

describe('suggestions', () => {
  it('keeps five, without repeats of what was typed', () => {
    const answer = ['react', ['React', 'react a', 'react a', 'react b', 7, 'react c', 'react d', 'react e', 'react f']];
    expect(readSuggestions(answer, 'react')).toEqual(['react a', 'react b', 'react c', 'react d', 'react e']);
  });
  it('gives none for an answer it cannot read', () => {
    for (const bad of [null, {}, [], ['x', 'y']]) expect(readSuggestions(bad, 'x')).toEqual([]);
  });
});

describe('browser bookmarks', () => {
  it('finds web pages in every folder, once, that Helios does not have', () => {
    const tree = [{
      title: '',
      children: [
        { title: 'Work', children: [{ title: 'Linear', url: 'https://linear.app/' }, { title: '', url: 'https://a.com/b' }] },
        { title: 'Again', url: 'https://linear.app' },
        { title: 'GitHub', url: 'https://github.com/' },
        { title: 'Script', url: 'javascript:void 0' },
      ],
    }];
    expect(findPages(tree, [{ url: 'https://github.com' }])).toEqual([
      { name: 'Linear', url: 'https://linear.app/', folder: 'Work' },
      { name: 'a.com/b', url: 'https://a.com/b', folder: 'Work' },
    ]);
  });
});
