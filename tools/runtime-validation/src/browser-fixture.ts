import { RuntimeLifecycleController } from '@wgs/runtime-core';
import { createPixiRuntime } from '@wgs/runtime-pixi';
import { createThreeRuntime } from '@wgs/runtime-three';

export { IndexedDbSaveStore } from '@wgs/persistence';

export async function mountTestRuntime(kind: 'pixi' | 'three', host: HTMLElement) {
  let frames = 0;
  const countFrame = () => {
    frames += 1;
  };
  const runtime = await (kind === 'pixi'
    ? createPixiRuntime({ host }).then((pixi) => {
        pixi.app.ticker.add(countFrame);
        return pixi;
      })
    : createThreeRuntime({ host, onFrame: countFrame }));
  try {
    const lifecycle = new RuntimeLifecycleController({ runtime, host });
    return { runtime, lifecycle, getFrames: () => frames };
  } catch (error) {
    await runtime.destroy();
    throw error;
  }
}
