import ffmpeg from '@motion-canvas/ffmpeg';
import motionCanvas from '@motion-canvas/vite-plugin';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

const repositoryRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');

export default defineConfig({
  publicDir: resolve(repositoryRoot, 'workspace/public'),
  plugins: [
    motionCanvas({
      project: './apps/renderer/src/project.ts',
    }),
    ffmpeg(),
  ],
});
