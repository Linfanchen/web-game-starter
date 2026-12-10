import { z } from 'zod';

export const RuntimeProfileSchema = z.enum([
  'dom-local',
  '2d-phaser-local',
  '2d-pixi-local',
  '3d-three-local',
  '3d-three-physics',
  '2d-phaser-online',
  'headless-simulation',
]);

export const CapabilitySchema = z.enum([
  'physics',
  'multiplayer',
  'persistence',
  'leaderboard',
  'analytics',
  'replay',
]);

export const GameManifestSchema = z.object({
  id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9][a-z0-9-]*$/),
  title: z.string().min(1).max(80),
  version: z.string().min(1),
  profile: RuntimeProfileSchema,
  capabilities: z.array(CapabilitySchema).default([]),
  assetBundles: z
    .array(
      z.object({
        id: z.string().min(1),
        path: z.string().min(1),
        hash: z.string().optional(),
      }),
    )
    .default([]),
});

export type GameManifest = z.infer<typeof GameManifestSchema>;
export type RuntimeProfile = z.infer<typeof RuntimeProfileSchema>;
export type Capability = z.infer<typeof CapabilitySchema>;

export function parseGameManifest(input: unknown): GameManifest {
  return GameManifestSchema.parse(input);
}
