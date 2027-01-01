import { describe, expect, it } from 'vitest';
import { orderBuilds } from '../src/game/own-build.js';

const builds = ['0.3.0', '0.2.0'];

describe('what plays a kept match', () => {
  it('is the build of its version, and then what plays now', () => {
    expect(orderBuilds('0.2.0', { builds, chosen: null, current: '0.3.0' })).toEqual([
      '0.2.0',
      null,
    ]);
    expect(orderBuilds('0.2.0', { builds, chosen: '0.3.0', current: '0.3.0' })).toEqual([
      '0.2.0',
      '0.3.0',
    ]);
  });

  it('is first the files, for the version that the designer works on', () => {
    expect(orderBuilds('0.3.0', { builds, chosen: null, current: '0.3.0' })).toEqual([
      null,
      '0.3.0',
      null,
    ]);
  });

  it('is only what plays now when there is no other build', () => {
    expect(orderBuilds('0.1.0', { builds, chosen: null, current: '0.3.0' })).toEqual([null]);
    expect(orderBuilds('0.2.0', { builds, chosen: '0.2.0', current: '0.3.0' })).toEqual(['0.2.0']);
  });
});
