import { z } from 'zod';
import type { AssetDescriptor } from '@wgs/contracts';

export const AssetTypeSchema = z.enum(['image', 'spritesheet', 'atlas', 'audio', 'json', 'text']);
export const AssetDescriptorSchema = z.object({
  id: z.string().min(1),
  type: AssetTypeSchema,
  source: z.string().min(1),
  metadata: z.record(z.unknown()).optional(),
});
export const AssetBundleManifestSchema = z
  .object({
    id: z.string().min(1),
    version: z.string().min(1).default('1'),
    assets: z.array(AssetDescriptorSchema),
  })
  .superRefine((bundle, context) => {
    const ids = new Set<string>();
    for (const asset of bundle.assets) {
      if (ids.has(asset.id))
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate asset id in bundle ${bundle.id}: ${asset.id}`,
        });
      ids.add(asset.id);
    }
  });
export const AssetCatalogSchema = z
  .object({
    schemaVersion: z.number().int().positive().default(1),
    bundles: z.array(AssetBundleManifestSchema),
  })
  .superRefine((catalog, context) => {
    const ids = new Set<string>();
    for (const bundle of catalog.bundles) {
      if (ids.has(bundle.id))
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate asset bundle id: ${bundle.id}`,
        });
      ids.add(bundle.id);
    }
  });

export type AssetType = z.infer<typeof AssetTypeSchema>;
export type AssetBundleManifest = z.infer<typeof AssetBundleManifestSchema>;
export type AssetCatalog = z.infer<typeof AssetCatalogSchema>;

export function parseAssetCatalog(input: unknown): AssetCatalog {
  return AssetCatalogSchema.parse(input);
}

/** Structural conversion keeps content validation separate from runtime resource loading. */
export interface ValidatedAssetBundle {
  readonly id: string;
  readonly assets: readonly AssetDescriptor[];
}

export function toAssetBundle(manifest: AssetBundleManifest): ValidatedAssetBundle {
  return { id: manifest.id, assets: manifest.assets.map((asset) => ({ ...asset })) };
}
