import ffmpegModule from '@motion-canvas/ffmpeg';
import motionCanvasModule from '@motion-canvas/vite-plugin';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

const repositoryRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');

// Motion Canvas 3.17.x publishes these Vite plugins as CommonJS modules.
// In an ESM package, Vite may expose the callable default under `.default`.
const motionCanvas =
  typeof motionCanvasModule === 'function'
    ? motionCanvasModule
    : (motionCanvasModule as unknown as {default: typeof motionCanvasModule}).default;
const ffmpeg =
  typeof ffmpegModule === 'function'
    ? ffmpegModule
    : (ffmpegModule as unknown as {default: typeof ffmpegModule}).default;

export default defineConfig({
  publicDir: resolve(repositoryRoot, 'workspace/public'),
  plugins: [
    motionCanvas({
      project: './apps/renderer/src/project.ts',
    }),
    ffmpeg(),
  ],
});
