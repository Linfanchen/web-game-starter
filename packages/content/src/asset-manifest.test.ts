import { describe, expect, it } from 'vitest';
import { parseAssetCatalog, toAssetBundle } from './asset-manifest.js';

describe('asset manifest', () => {
  it('validates versioned bundles and converts them to runtime bundles', () => {
    const catalog = parseAssetCatalog({
      bundles: [
        { id: 'level-01', assets: [{ id: 'hero', type: 'image', source: '/assets/hero.png' }] },
      ],
    });
    expect(catalog.schemaVersion).toBe(1);
    expect(toAssetBundle(catalog.bundles[0]!)).toEqual({
      id: 'level-01',
      assets: [{ id: 'hero', type: 'image', source: '/assets/hero.png' }],
    });
  });

  it('rejects duplicate bundle identifiers, duplicate asset identifiers and malformed descriptors', () => {
    expect(() =>
      parseAssetCatalog({
        bundles: [
          { id: 'same', assets: [] },
          { id: 'same', assets: [] },
        ],
      }),
    ).toThrow();
    expect(() =>
      parseAssetCatalog({
        bundles: [
          {
            id: 'x',
            assets: [
              { id: 'same', type: 'image', source: '/a.png' },
              { id: 'same', type: 'image', source: '/b.png' },
            ],
          },
        ],
      }),
    ).toThrow();
    expect(() =>
      parseAssetCatalog({
        bundles: [{ id: 'x', assets: [{ id: '', type: 'image', source: '' }] }],
      }),
    ).toThrow();
  });
});
