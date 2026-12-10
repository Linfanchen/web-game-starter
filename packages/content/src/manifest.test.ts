import { describe, expect, it } from 'vitest';
import { parseGameManifest } from './manifest.js';

describe('GameManifest', () => {
  it.each(['dom-local', '2d-phaser-local'])(
    'validates a %s manifest and applies defaults',
    (profile) => {
      expect(
        parseGameManifest({
          id: 'my-puzzle',
          title: 'My Puzzle',
          version: '0.1.0',
          profile,
        }),
      ).toMatchObject({
        id: 'my-puzzle',
        capabilities: [],
        assetBundles: [],
      });
    },
  );

  it('rejects malformed ids', () => {
    expect(() =>
      parseGameManifest({
        id: 'My Puzzle!',
        title: 'Invalid',
        version: '0.1.0',
        profile: '2d-phaser-local',
      }),
    ).toThrow();
  });
});
