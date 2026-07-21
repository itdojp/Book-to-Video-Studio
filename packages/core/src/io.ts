import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {assertVideoProject, type VideoProject} from './schema.ts';

export async function readVideoProject(path: string): Promise<VideoProject> {
  const content = await readFile(path, 'utf8');
  const parsed: unknown = JSON.parse(content);
  assertVideoProject(parsed);
  return parsed;
}

export async function writeVideoProject(
  path: string,
  project: VideoProject,
): Promise<void> {
  assertVideoProject(project);
  await mkdir(dirname(path), {recursive: true});
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(project, null, 2)}\n`, 'utf8');
  await rename(temporary, path);
}
