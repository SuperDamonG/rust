import { clock, draw, frame, frameLoop, init, surface, type Frame } from 'vgpu';

import shader from './terrain.wgsl';

const COLUMNS = 560;
const ROWS = 320;
const INTRO_SECONDS = 2.4;

export async function renderTerrain(canvas: HTMLCanvasElement): Promise<() => void> {
    const gpu = await init();
    const output = surface(gpu, canvas, { dpr: [1, 2], clearColor: [0, 0, 0, 0] });

    const terrain = draw(gpu, {
        shader,
        vertices: 6,
        instances: COLUMNS * ROWS,
        blend: { color: { src: 'one', dst: 'one-minus-src-alpha' }, alpha: { src: 'one', dst: 'one-minus-src-alpha' } },
    });

    await terrain.compile(output);

    const render = (currentFrame: Frame, time: number, intro: number) => {
        terrain.set({
            params: {
                resolution: output.size,
                time,
                intro,
                pixelRatio: output.dpr,
                aspect: output.size[0] / output.size[1],
                columns: COLUMNS,
                rows: ROWS,
            },
        });
        currentFrame.pass(output, terrain);
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const renderStatic = () => frame(gpu, (currentFrame) => render(currentFrame, 0, 1));

        // ResizeObserver delivers an initial notification as well as later size changes.
        const observer = new ResizeObserver(renderStatic);
        observer.observe(canvas);

        const currentResolution = () => window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
        let resolution = currentResolution();
        const onResolutionChange = () => {
            resolution = currentResolution();
            resolution.addEventListener('change', onResolutionChange, { once: true });
            renderStatic();
        };
        resolution.addEventListener('change', onResolutionChange, { once: true });

        const stop = () => {
            observer.disconnect();
            resolution.removeEventListener('change', onResolutionChange);
        };
        void gpu.lost.then(stop);

        return () => {
            stop();
            gpu.dispose();
        };
    }

    const time = clock(gpu);
    frameLoop(gpu, (currentFrame) => {
        render(currentFrame, time.time, 1 - (1 - Math.min(1, time.time / INTRO_SECONDS)) ** 3);
    });

    return () => gpu.dispose();
}
