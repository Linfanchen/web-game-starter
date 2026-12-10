import type { compileAssetRelease as CompileAssetRelease } from '@wgs/content-pipeline';
import { tsImport } from 'tsx/esm/api';
import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import catalog from './assets/catalog.json';

function faviconSource(manifest: typeof catalog): string {
  const icon = manifest.bundles
    .find((bundle) => bundle.id === 'playroom-brand')
    ?.assets.find((asset) => asset.id === 'favicon');
  if (!icon) throw new Error('The Playroom catalog must declare its favicon.');
  return icon.source;
}

function playroomAssets(): Plugin {
  const sourceDirectory = fileURLToPath(new URL('./assets/', import.meta.url));
  let build = false;
  let favicon = `./assets/${faviconSource(catalog)}`;

  return {
    name: 'playroom-assets',
    configResolved(config) {
      build = config.command === 'build';
    },
    async buildStart() {
      if (!build) return;
      // Vite externalizes workspace imports while loading its config. Resolve the
      // source package with the same TypeScript loader used by the publish command.
      const { compileAssetRelease }: { compileAssetRelease: typeof CompileAssetRelease } =
        await tsImport('@wgs/content-pipeline', import.meta.url);
      const release = await compileAssetRelease(sourceDirectory, catalog);
      const folder = `content/releases/${release.id}`;
      for (const [path, source] of release.files)
        this.emitFile({ type: 'asset', fileName: `${folder}/${path}`, source });
      favicon = `./${folder}/${faviconSource(release.catalog)}`;
    },
    transformIndexHtml() {
      return [
        {
          tag: 'link',
          attrs: { rel: 'icon', type: 'image/svg+xml', href: favicon },
          injectTo: 'head',
        },
      ];
    },
  };
}

export default defineConfig({
  plugins: [playroomAssets()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        game: fileURLToPath(new URL('./gem-runner.html', import.meta.url)),
      },
    },
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 900,
  },
});
