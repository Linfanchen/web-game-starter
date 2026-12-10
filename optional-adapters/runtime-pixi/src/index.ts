import type { RendererPort, RuntimeAdapter, RuntimeState } from '@wgs/contracts';

export interface PixiAdapterOptions {
  readonly host: HTMLElement;
  readonly background?: number | string;
}

/** Pixi renderer adapter. Pixi is imported only when this factory is called. */
export async function createPixiRenderer(options: PixiAdapterOptions) {
  const { Application } = await import('pixi.js');
  const app = new Application();

  await app.init({
    background: options.background ?? '#0b1220',
    resizeTo: options.host,
    antialias: true,
  });
  options.host.appendChild(app.canvas);

  const adapter: RendererPort & { readonly canvas: HTMLCanvasElement; readonly app: typeof app } = {
    id: 'pixi',
    app,
    canvas: app.canvas,
    resize(width, height) {
      app.renderer.resize(Math.max(1, width), Math.max(1, height));
    },
    dispose() {
      app.destroy(true, { children: true });
    },
  };
  return adapter;
}

/** Full Pixi runtime lifecycle adapter. Pixi owns its ticker; the shared browser controller owns page/resize policy. */
export async function createPixiRuntime(options: PixiAdapterOptions) {
  const { Application } = await import('pixi.js');
  const app = new Application();
  await app.init({
    background: options.background ?? '#0b1220',
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoStart: false,
  });
  options.host.appendChild(app.canvas);
  let state: RuntimeState = 'running';
  app.start();

  const runtime: RuntimeAdapter &
    RendererPort & {
      readonly canvas: HTMLCanvasElement;
      readonly app: typeof app;
      readonly stage: typeof app.stage;
    } = {
    id: 'pixi',
    app,
    stage: app.stage,
    canvas: app.canvas,
    get state() {
      return state;
    },
    pause() {
      if (state !== 'running') return;
      app.stop();
      state = 'paused';
    },
    resume() {
      if (state !== 'paused') return;
      app.start();
      state = 'running';
    },
    resize(width, height) {
      app.renderer.resolution = Math.min(window.devicePixelRatio || 1, 2);
      app.renderer.resize(Math.max(1, width), Math.max(1, height));
    },
    dispose() {
      if (state === 'destroyed') return;
      state = 'destroyed';
      app.destroy({ removeView: true }, { children: true });
    },
    destroy() {
      this.dispose();
    },
  };
  return runtime;
}
