import { describe, expect, it } from 'vitest';
import { findHostGlobals } from '../src/build/sandbox-check.js';

describe('the globals that rules and agents may not use', () => {
  it('finds globals of a browser, of Node.js and of the network', () => {
    expect(
      findHostGlobals('export const load = () => fetch("/x").then(() => document.title);'),
    ).toEqual(['fetch', 'document']);
    expect(findHostGlobals('export const env = process.env.MODE; setTimeout(() => 1, 0);')).toEqual(
      ['process', 'setTimeout'],
    );
  });

  it('finds them through globalThis', () => {
    expect(findHostGlobals('export const now = () => globalThis.performance.now();')).toEqual([
      'performance',
    ]);
  });

  it('allows names that are only properties or keys', () => {
    expect(
      findHostGlobals('const view = { window: 1, document: 2 }; export const w = view.window;'),
    ).toEqual([]);
  });

  it('allows names that the module declares itself', () => {
    expect(
      findHostGlobals(
        'function show(document) { return document; } const { navigator } = {}; export { show, navigator };',
      ),
    ).toEqual([]);
  });

  it('allows a global that the module checks with typeof first', () => {
    expect(
      findHostGlobals(
        'export const isWorker = typeof navigator !== "undefined" && navigator.userAgent.length > 0;',
      ),
    ).toEqual([]);
  });

  it('allows the globals of ECMAScript', () => {
    expect(
      findHostGlobals('export const x = Math.max(1, JSON.parse("2"), new Map().size);'),
    ).toEqual([]);
  });
});
