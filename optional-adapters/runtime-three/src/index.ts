import type { RendererPort, RuntimeAdapter, RuntimeState } from '@wgs/contracts';

export interface ThreeAdapterOptions {
  readonly host: HTMLElement;
  readonly width?: number;
  readonly height?: number;
  readonly antialias?: boolean;
}

/** Three.js renderer adapter. Scene composition remains owned by the game App. */
export async function createThreeRenderer(options: ThreeAdapterOptions) {
  const THREE = await import('three');
  const renderer = new THREE.WebGLRenderer({
    antialias: options.antialias ?? true,
    alpha: false,
  });

  const width = Math.max(1, (options.width ?? options.host.clientWidth) || 800);
  const height = Math.max(1, (options.height ?? options.host.clientHeight) || 600);
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  options.host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
  camera.position.set(0, 2, 6);

  const adapter: RendererPort & {
    readonly canvas: HTMLCanvasElement;
    readonly THREE: typeof THREE;
    readonly renderer: typeof renderer;
    readonly scene: typeof scene;
    readonly camera: typeof camera;
    render(): void;
  } = {
    id: 'three',
    THREE,
    renderer,
    scene,
    camera,
    canvas: renderer.domElement,
    render() {
      renderer.render(scene, camera);
    },
    resize(nextWidth, nextHeight) {
      const safeWidth = Math.max(1, nextWidth);
      const safeHeight = Math.max(1, nextHeight);
      camera.aspect = safeWidth / safeHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(safeWidth, safeHeight);
    },
    dispose() {
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
  return adapter;
}

export interface ThreeRuntimeOptions extends ThreeAdapterOptions {
  /** Called before each render. Feed fixed-step simulation from this callback, not variable-delta Domain updates. */
  readonly onFrame?: (deltaMs: number, elapsedMs: number) => void;
}

/** Three runtime with a single owned animation loop and the common RuntimeAdapter lifecycle. */
export async function createThreeRuntime(options: ThreeRuntimeOptions) {
  const THREE = await import('three');
  const renderer = new THREE.WebGLRenderer({ antialias: options.antialias ?? true, alpha: false });
  const width = Math.max(1, (options.width ?? options.host.clientWidth) || 800);
  const height = Math.max(1, (options.height ?? options.host.clientHeight) || 600);
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  options.host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
  camera.position.set(0, 2, 6);
  let state: RuntimeState = 'running';
  let previousTime = 0;
  let elapsedMs = 0;

  const renderFrame = (time: number): void => {
    if (state !== 'running') return;
    const deltaMs = previousTime === 0 ? 0 : Math.min(100, Math.max(0, time - previousTime));
    previousTime = time;
    elapsedMs += deltaMs;
    options.onFrame?.(deltaMs, elapsedMs);
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(renderFrame);

  const runtime: RuntimeAdapter &
    RendererPort & {
      readonly canvas: HTMLCanvasElement;
      readonly THREE: typeof THREE;
      readonly renderer: typeof renderer;
      readonly scene: typeof scene;
      readonly camera: typeof camera;
      render(): void;
    } = {
    id: 'three',
    THREE,
    renderer,
    scene,
    camera,
    canvas: renderer.domElement,
    get state() {
      return state;
    },
    render() {
      renderer.render(scene, camera);
    },
    pause() {
      if (state !== 'running') return;
      renderer.setAnimationLoop(null);
      previousTime = 0;
      state = 'paused';
    },
    resume() {
      if (state !== 'paused') return;
      previousTime = 0;
      renderer.setAnimationLoop(renderFrame);
      state = 'running';
    },
    resize(nextWidth, nextHeight) {
      const safeWidth = Math.max(1, nextWidth);
      const safeHeight = Math.max(1, nextHeight);
      camera.aspect = safeWidth / safeHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(safeWidth, safeHeight);
    },
    dispose() {
      if (state === 'destroyed') return;
      state = 'destroyed';
      renderer.setAnimationLoop(null);
      renderer.dispose();
      renderer.domElement.remove();
    },
    destroy() {
      this.dispose();
    },
  };
  return runtime;
}
