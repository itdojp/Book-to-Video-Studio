import type {VideoProject, VideoScene} from './schema.ts';

export interface CaptionCue {
  startSeconds: number;
  endSeconds: number;
  text: string;
}

function splitCaptionText(text: string, maxCharacters = 36): string[] {
  const sentences = text
    .split(/(?<=[。！？!?])/) 
    .map(value => value.trim())
    .filter(Boolean);
  const result: string[] = [];
  for (const sentence of sentences.length ? sentences : [text]) {
    if (sentence.length <= maxCharacters) {
      result.push(sentence);
      continue;
    }
    for (let index = 0; index < sentence.length; index += maxCharacters) {
      result.push(sentence.slice(index, index + maxCharacters));
    }
  }
  return result.filter(Boolean);
}

export function buildCaptionCues(project: VideoProject): CaptionCue[] {
  const cues: CaptionCue[] = [];
  let sceneStart = 0;
  for (const scene of project.scenes) {
    const chunks = splitCaptionText(scene.narration);
    const available = Math.max(0.5, scene.durationSeconds - 0.4);
    const totalWeight = chunks.reduce((sum, chunk) => sum + chunk.length, 0) || 1;
    let cursor = sceneStart + 0.2;
    for (const chunk of chunks) {
      const duration = available * (chunk.length / totalWeight);
      cues.push({
        startSeconds: cursor,
        endSeconds: Math.min(sceneStart + scene.durationSeconds, cursor + duration),
        text: chunk,
      });
      cursor += duration;
    }
    sceneStart += scene.durationSeconds;
  }
  return cues;
}

function formatTimestamp(seconds: number, decimalSeparator: ',' | '.'): string {
  const totalMilliseconds = Math.max(0, Math.round(seconds * 1000));
  const milliseconds = totalMilliseconds % 1000;
  const totalSeconds = Math.floor(totalMilliseconds / 1000);
  const second = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minute = totalMinutes % 60;
  const hour = Math.floor(totalMinutes / 60);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}${decimalSeparator}${String(milliseconds).padStart(3, '0')}`;
}

export function toSrt(project: VideoProject): string {
  return buildCaptionCues(project)
    .map(
      (cue, index) =>
        `${index + 1}\n${formatTimestamp(cue.startSeconds, ',')} --> ${formatTimestamp(cue.endSeconds, ',')}\n${cue.text}\n`,
    )
    .join('\n');
}

export function toVtt(project: VideoProject): string {
  const body = buildCaptionCues(project)
    .map(
      cue =>
        `${formatTimestamp(cue.startSeconds, '.')} --> ${formatTimestamp(cue.endSeconds, '.')}\n${cue.text}\n`,
    )
    .join('\n');
  return `WEBVTT\n\n${body}`;
}

function formatChapterTime(seconds: number): string {
  const rounded = Math.floor(seconds);
  const second = rounded % 60;
  const totalMinutes = Math.floor(rounded / 60);
  const minute = totalMinutes % 60;
  const hour = Math.floor(totalMinutes / 60);
  return hour > 0
    ? `${hour}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`
    : `${minute}:${String(second).padStart(2, '0')}`;
}

export function chapterMarkers(project: VideoProject): string {
  let cursor = 0;
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const scene of project.scenes) {
    const key = scene.title.trim() || scene.id;
    if (!seen.has(key)) {
      lines.push(`${formatChapterTime(cursor)} ${key}`);
      seen.add(key);
    }
    cursor += scene.durationSeconds;
  }
  return `${lines.join('\n')}\n`;
}

export function youtubeDescription(project: VideoProject): string {
  const description = project.description ? `${project.description}\n\n` : '';
  const credits = project.credits.length
    ? `\n## クレジット\n\n${project.credits.map(item => `- ${item}`).join('\n')}\n`
    : '';
  return `${description}## 目次\n\n${chapterMarkers(project)}${credits}`;
}

export function sceneStartSeconds(project: VideoProject, scene: VideoScene): number {
  let cursor = 0;
  for (const candidate of project.scenes) {
    if (candidate.id === scene.id) return cursor;
    cursor += candidate.durationSeconds;
  }
  return cursor;
}
