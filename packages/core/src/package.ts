import {copyFile, mkdir, writeFile} from 'node:fs/promises';
import {basename, resolve} from 'node:path';
import {
  chapterMarkers,
  toSrt,
  toVtt,
  youtubeDescription,
} from './captions.ts';
import type {VideoProject} from './schema.ts';

export interface ExportPackageOptions {
  outputDirectory: string;
  videoPath?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapTitle(title: string, max = 18): string[] {
  const characters = [...title];
  const lines: string[] = [];
  for (let index = 0; index < characters.length; index += max) {
    lines.push(characters.slice(index, index + max).join(''));
  }
  return lines.slice(0, 3);
}

function thumbnailSvg(project: VideoProject): string {
  const lines = wrapTitle(project.title);
  const text = lines
    .map(
      (line, index) =>
        `<text x="110" y="${390 + index * 125}" font-size="92" font-weight="700" fill="${escapeXml(project.theme.foreground)}">${escapeXml(line)}</text>`,
    )
    .join('\n  ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <rect width="1280" height="720" fill="${escapeXml(project.theme.background)}"/>
  <rect x="70" y="70" width="20" height="580" rx="10" fill="${escapeXml(project.theme.accent)}"/>
  <text x="110" y="230" font-size="42" font-weight="600" fill="${escapeXml(project.theme.accent)}">TECHNICAL EXPLAINER</text>
  ${text}
</svg>
`;
}

export async function exportYouTubePackage(
  project: VideoProject,
  options: ExportPackageOptions,
): Promise<string[]> {
  const output = resolve(options.outputDirectory);
  await mkdir(output, {recursive: true});
  const writes: Array<Promise<unknown>> = [
    writeFile(resolve(output, 'project.json'), `${JSON.stringify(project, null, 2)}\n`),
    writeFile(resolve(output, 'captions.srt'), toSrt(project)),
    writeFile(resolve(output, 'captions.vtt'), toVtt(project)),
    writeFile(resolve(output, 'chapter-markers.txt'), chapterMarkers(project)),
    writeFile(resolve(output, 'youtube-title.txt'), `${project.title.slice(0, 100)}\n`),
    writeFile(resolve(output, 'youtube-description.md'), youtubeDescription(project)),
    writeFile(resolve(output, 'youtube-tags.txt'), `${project.tags.join(', ')}\n`),
    writeFile(resolve(output, 'credits.txt'), `${project.credits.join('\n')}\n`),
    writeFile(resolve(output, 'thumbnail.svg'), thumbnailSvg(project)),
    writeFile(
      resolve(output, 'README.txt'),
      'video.mp4, thumbnail, captions, title, description and chapter markers are intended for manual upload through YouTube Studio.\n',
    ),
  ];
  await Promise.all(writes);

  const files = [
    'project.json',
    'captions.srt',
    'captions.vtt',
    'chapter-markers.txt',
    'youtube-title.txt',
    'youtube-description.md',
    'youtube-tags.txt',
    'credits.txt',
    'thumbnail.svg',
    'README.txt',
  ];
  if (options.videoPath) {
    const destination = resolve(output, 'video.mp4');
    await copyFile(resolve(options.videoPath), destination);
    files.unshift('video.mp4');
  }
  return files.map(file => resolve(output, basename(file)));
}
