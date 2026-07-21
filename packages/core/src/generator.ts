import {createHash} from 'node:crypto';
import {basename, extname} from 'node:path';
import type {
  BookBlock,
  HeadingBlock,
  ParsedBookDocument,
  ParagraphBlock,
} from './markdown.ts';
import {
  DEFAULT_THEME,
  DEFAULT_VIDEO,
  DEFAULT_VOICE,
  type SourceReference,
  type VideoProject,
  type VideoScene,
} from './schema.ts';
import {sanitizeSvg} from './security.ts';

export interface InlineAsset {
  path: string;
  content: string;
}

export interface GenerateOptions {
  title?: string;
  subtitle?: string;
  projectId?: string;
  targetMinutes?: number;
  maxNarrationCharacters?: number;
  charactersPerSecond?: number;
}

export interface GenerateResult {
  project: VideoProject;
  assets: InlineAsset[];
}

function slugify(value: string): string {
  const ascii = value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (ascii) return ascii.slice(0, 64);
  return `project-${createHash('sha1').update(value).digest('hex').slice(0, 10)}`;
}

function sourceReference(
  sourcePath: string,
  block: BookBlock,
  headingPath: string[],
): SourceReference {
  return {
    path: sourcePath,
    startLine: block.startLine,
    endLine: block.endLine,
    headingPath: [...headingPath],
  };
}

export function estimateDurationSeconds(
  narration: string,
  charactersPerSecond = 7.5,
  minimum = 4,
  maximum = 24,
): number {
  const compactLength = narration.replace(/\s/g, '').length;
  const estimated = compactLength / charactersPerSecond + 1.2;
  return Number(Math.min(maximum, Math.max(minimum, estimated)).toFixed(2));
}

function splitNarration(text: string, maxCharacters: number): string[] {
  if (text.length <= maxCharacters) return [text];
  const sentences = text
    .split(/(?<=[。！？!?])/) 
    .map(value => value.trim())
    .filter(Boolean);
  if (sentences.length === 0) return [text];
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > maxCharacters) {
      chunks.push(current);
      current = sentence;
    } else {
      current += sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks.flatMap(chunk => {
    if (chunk.length <= maxCharacters) return [chunk];
    const parts: string[] = [];
    for (let offset = 0; offset < chunk.length; offset += maxCharacters) {
      parts.push(chunk.slice(offset, offset + maxCharacters));
    }
    return parts;
  });
}

function titleFromDocument(document: ParsedBookDocument): string {
  const frontMatterTitle = document.frontMatter.title;
  if (typeof frontMatterTitle === 'string' && frontMatterTitle.trim()) {
    return frontMatterTitle.trim();
  }
  const firstHeading = document.blocks.find(
    (block): block is HeadingBlock => block.type === 'heading' && block.level === 1,
  );
  if (firstHeading) return firstHeading.text;
  return basename(document.sourcePath, extname(document.sourcePath));
}

function descriptionFromDocument(document: ParsedBookDocument): string | undefined {
  const description = document.frontMatter.description;
  if (typeof description === 'string' && description.trim()) {
    return description.trim();
  }
  const firstParagraph = document.blocks.find(
    (block): block is ParagraphBlock => block.type === 'paragraph',
  );
  return firstParagraph?.text;
}

function sceneId(index: number, title: string): string {
  const readable = slugify(title).slice(0, 32);
  return `scene-${String(index + 1).padStart(3, '0')}-${readable}`;
}

function scaleDurations(scenes: VideoScene[], targetMinutes?: number): void {
  if (!targetMinutes || targetMinutes <= 0) return;
  const current = scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);
  if (current === 0) return;
  const factor = Math.min(1.5, Math.max(0.65, (targetMinutes * 60) / current));
  for (const scene of scenes) {
    scene.durationSeconds = Number(Math.max(3, scene.durationSeconds * factor).toFixed(2));
  }
}

export function generateVideoProject(
  document: ParsedBookDocument,
  options: GenerateOptions = {},
): GenerateResult {
  const maxNarrationCharacters = options.maxNarrationCharacters ?? 220;
  const charactersPerSecond = options.charactersPerSecond ?? 7.5;
  const projectTitle = options.title ?? titleFromDocument(document);
  const projectId = options.projectId ?? slugify(projectTitle);
  const scenes: VideoScene[] = [];
  const assets: InlineAsset[] = [];
  const headingStack: string[] = [];
  let currentHeading = projectTitle;

  const addScene = (
    scene: Omit<VideoScene, 'id' | 'durationSeconds'> & {
      durationSeconds?: number;
    },
  ): void => {
    scenes.push({
      ...scene,
      id: sceneId(scenes.length, scene.title || scene.kind),
      durationSeconds:
        scene.durationSeconds ??
        estimateDurationSeconds(scene.narration, charactersPerSecond),
    });
  };

  const firstBlock = document.blocks[0] ?? {
    type: 'paragraph' as const,
    text: projectTitle,
    startLine: 1,
    endLine: 1,
  };
  addScene({
    kind: 'title',
    title: projectTitle,
    body: options.subtitle ?? descriptionFromDocument(document),
    narration: projectTitle,
    source: sourceReference(document.sourcePath, firstBlock, [projectTitle]),
    durationSeconds: 4,
  });

  for (const block of document.blocks) {
    if (block.type === 'heading') {
      while (headingStack.length >= block.level) headingStack.pop();
      headingStack.push(block.text);
      currentHeading = block.text;
      if (block.level === 1 && block.text === projectTitle) continue;
      addScene({
        kind: 'section',
        title: block.text,
        narration: block.text,
        source: sourceReference(document.sourcePath, block, headingStack),
        durationSeconds: 3.5,
      });
      continue;
    }

    if (block.type === 'paragraph') {
      for (const chunk of splitNarration(block.text, maxNarrationCharacters)) {
        addScene({
          kind: 'section',
          title: currentHeading,
          body: chunk,
          narration: chunk,
          source: sourceReference(document.sourcePath, block, headingStack),
        });
      }
      continue;
    }

    if (block.type === 'list') {
      const narration = block.items.join('。') + (block.items.length ? '。' : '');
      addScene({
        kind: 'bullets',
        title: currentHeading,
        bullets: block.items,
        narration,
        source: sourceReference(document.sourcePath, block, headingStack),
      });
      continue;
    }

    if (block.type === 'code') {
      addScene({
        kind: 'code',
        title: currentHeading,
        narration: `${currentHeading}のコード例です。`,
        code: {
          language: block.language || 'text',
          text: block.text,
        },
        source: sourceReference(document.sourcePath, block, headingStack),
        durationSeconds: Math.max(6, Math.min(18, block.text.split('\n').length * 1.2)),
      });
      continue;
    }

    if (block.type === 'image') {
      addScene({
        kind: 'diagram',
        title: currentHeading,
        narration: block.alt || currentHeading,
        visual: {asset: block.src, alt: block.alt, fit: 'contain'},
        source: sourceReference(document.sourcePath, block, headingStack),
        durationSeconds: 6,
      });
      continue;
    }

    if (block.type === 'svg') {
      const digest = createHash('sha256').update(block.content).digest('hex').slice(0, 16);
      const path = `assets/generated-${digest}.svg`;
      assets.push({path, content: sanitizeSvg(block.content)});
      addScene({
        kind: 'diagram',
        title: currentHeading,
        narration: block.alt || currentHeading,
        visual: {asset: path, alt: block.alt, fit: 'contain'},
        source: sourceReference(document.sourcePath, block, headingStack),
        durationSeconds: 6,
      });
    }
  }

  const coveredHeadings = document.blocks
    .filter((block): block is HeadingBlock => block.type === 'heading' && block.level === 2)
    .map(block => block.text)
    .slice(0, 6);
  if (coveredHeadings.length > 0) {
    addScene({
      kind: 'summary',
      title: 'まとめ',
      bullets: coveredHeadings,
      narration: `${coveredHeadings.join('、')}について説明しました。`,
      source: sourceReference(
        document.sourcePath,
        document.blocks.at(-1) ?? firstBlock,
        ['まとめ'],
      ),
    });
  }

  scaleDurations(scenes, options.targetMinutes);
  const sourceHash = createHash('sha256')
    .update(JSON.stringify(document))
    .digest('hex');

  return {
    project: {
      schemaVersion: 1,
      id: projectId,
      title: projectTitle,
      subtitle: options.subtitle,
      description: descriptionFromDocument(document),
      source: {
        kind: 'markdown',
        path: document.sourcePath,
        hash: sourceHash,
        importedAt: new Date().toISOString(),
      },
      video: {...DEFAULT_VIDEO},
      theme: {...DEFAULT_THEME},
      voice: {...DEFAULT_VOICE},
      scenes,
      credits: [],
      tags: [],
    },
    assets,
  };
}
