export const SCENE_KINDS = [
  'title',
  'section',
  'bullets',
  'code',
  'diagram',
  'summary',
] as const;

export type SceneKind = (typeof SCENE_KINDS)[number];

export interface SourceReference {
  path: string;
  startLine: number;
  endLine: number;
  headingPath: string[];
}

export interface CodeVisual {
  language: string;
  text: string;
  highlightLines?: number[];
}

export interface SceneVisual {
  asset?: string;
  alt?: string;
  fit?: 'contain' | 'cover';
}

export interface VideoScene {
  id: string;
  kind: SceneKind;
  title: string;
  narration: string;
  durationSeconds: number;
  source: SourceReference;
  body?: string;
  bullets?: string[];
  code?: CodeVisual;
  visual?: SceneVisual;
  notes?: string;
}

export interface VideoTheme {
  background: string;
  surface: string;
  foreground: string;
  muted: string;
  accent: string;
  fontFamily: string;
  codeFontFamily: string;
}

export interface VoiceSettings {
  provider: 'none' | 'voicevox';
  speaker?: number;
  speedScale?: number;
  leadSilenceSeconds: number;
  tailSilenceSeconds: number;
}

export interface VideoSettings {
  width: number;
  height: number;
  fps: number;
}

export interface ProjectSource {
  kind: 'markdown';
  root?: string;
  path: string;
  hash: string;
  importedAt: string;
}

export interface ProjectAudio {
  path: string;
  generatedAt: string;
  provider: string;
}

export interface VideoProject {
  schemaVersion: 1;
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  source: ProjectSource;
  video: VideoSettings;
  theme: VideoTheme;
  voice: VoiceSettings;
  audio?: ProjectAudio;
  scenes: VideoScene[];
  credits: string[];
  tags: string[];
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
}

export const DEFAULT_THEME: VideoTheme = {
  background: '#0f172a',
  surface: '#172033',
  foreground: '#f8fafc',
  muted: '#cbd5e1',
  accent: '#38bdf8',
  fontFamily: 'Noto Sans JP, sans-serif',
  codeFontFamily: 'Noto Sans Mono CJK JP, monospace',
};

export const DEFAULT_VIDEO: VideoSettings = {
  width: 1920,
  height: 1080,
  fps: 30,
};

export const DEFAULT_VOICE: VoiceSettings = {
  provider: 'none',
  leadSilenceSeconds: 0.4,
  tailSilenceSeconds: 0.4,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function addIssue(
  issues: ValidationIssue[],
  path: string,
  condition: boolean,
  message: string,
): void {
  if (!condition) issues.push({path, message});
}

export function validateVideoProject(value: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isRecord(value)) {
    return {ok: false, issues: [{path: '$', message: 'object is required'}]};
  }

  addIssue(issues, 'schemaVersion', value.schemaVersion === 1, 'must be 1');
  addIssue(
    issues,
    'id',
    typeof value.id === 'string' && value.id.length > 0,
    'non-empty string is required',
  );
  addIssue(
    issues,
    'title',
    typeof value.title === 'string' && value.title.length > 0,
    'non-empty string is required',
  );
  addIssue(issues, 'source', isRecord(value.source), 'object is required');
  addIssue(issues, 'video', isRecord(value.video), 'object is required');
  addIssue(issues, 'theme', isRecord(value.theme), 'object is required');
  addIssue(issues, 'voice', isRecord(value.voice), 'object is required');
  addIssue(issues, 'scenes', Array.isArray(value.scenes), 'array is required');

  if (Array.isArray(value.scenes)) {
    addIssue(issues, 'scenes', value.scenes.length > 0, 'must not be empty');
    const ids = new Set<string>();
    value.scenes.forEach((scene, index) => {
      const base = `scenes[${index}]`;
      if (!isRecord(scene)) {
        issues.push({path: base, message: 'object is required'});
        return;
      }
      addIssue(
        issues,
        `${base}.id`,
        typeof scene.id === 'string' && scene.id.length > 0,
        'non-empty string is required',
      );
      if (typeof scene.id === 'string') {
        addIssue(issues, `${base}.id`, !ids.has(scene.id), 'must be unique');
        ids.add(scene.id);
      }
      addIssue(
        issues,
        `${base}.kind`,
        typeof scene.kind === 'string' &&
          SCENE_KINDS.includes(scene.kind as SceneKind),
        `must be one of ${SCENE_KINDS.join(', ')}`,
      );
      addIssue(
        issues,
        `${base}.title`,
        typeof scene.title === 'string',
        'string is required',
      );
      addIssue(
        issues,
        `${base}.narration`,
        typeof scene.narration === 'string',
        'string is required',
      );
      addIssue(
        issues,
        `${base}.durationSeconds`,
        typeof scene.durationSeconds === 'number' &&
          Number.isFinite(scene.durationSeconds) &&
          scene.durationSeconds > 0,
        'positive finite number is required',
      );
      addIssue(issues, `${base}.source`, isRecord(scene.source), 'object is required');
      if (isRecord(scene.source)) {
        addIssue(
          issues,
          `${base}.source.path`,
          typeof scene.source.path === 'string' && scene.source.path.length > 0,
          'non-empty string is required',
        );
        addIssue(
          issues,
          `${base}.source.startLine`,
          Number.isInteger(scene.source.startLine) &&
            Number(scene.source.startLine) > 0,
          'positive integer is required',
        );
        addIssue(
          issues,
          `${base}.source.endLine`,
          Number.isInteger(scene.source.endLine) &&
            Number(scene.source.endLine) >= Number(scene.source.startLine),
          'must be greater than or equal to startLine',
        );
      }
    });
  }

  return {ok: issues.length === 0, issues};
}

export function assertVideoProject(value: unknown): asserts value is VideoProject {
  const result = validateVideoProject(value);
  if (!result.ok) {
    const detail = result.issues
      .map(issue => `${issue.path}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid VideoProject:\n${detail}`);
  }
}

export function projectDurationSeconds(project: VideoProject): number {
  return project.scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);
}
