import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {access, mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {readVideoProject, writeVideoProject} from '../packages/core/src/io.ts';
import {parseArgs, numberArg, stringArg} from './args.ts';

interface Pronunciations {
  [surface: string]: string;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function replacePronunciations(
  text: string,
  pronunciations: Pronunciations,
): string {
  return Object.entries(pronunciations)
    .sort(([left], [right]) => right.length - left.length)
    .reduce((result, [surface, reading]) => result.replaceAll(surface, reading), text);
}

async function run(
  command: string,
  arguments_: string[],
  capture = false,
): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, arguments_, {
      stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    });
    let stdout = '';
    let stderr = '';
    if (capture) {
      child.stdout?.setEncoding('utf8');
      child.stderr?.setEncoding('utf8');
      child.stdout?.on('data', chunk => {
        stdout += chunk;
      });
      child.stderr?.on('data', chunk => {
        stderr += chunk;
      });
    }
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolvePromise(stdout.trim());
      else reject(new Error(`${command} exited with ${code}: ${stderr.trim()}`));
    });
  });
}

async function durationSeconds(path: string): Promise<number> {
  const output = await run(
    'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      path,
    ],
    true,
  );
  const duration = Number(output);
  if (!Number.isFinite(duration)) throw new Error(`Cannot read audio duration: ${path}`);
  return duration;
}

async function synthesize(
  baseUrl: string,
  speaker: number,
  speedScale: number,
  text: string,
): Promise<Buffer> {
  const queryUrl = new URL('/audio_query', baseUrl);
  queryUrl.searchParams.set('speaker', String(speaker));
  queryUrl.searchParams.set('text', text);
  const queryResponse = await fetch(queryUrl, {method: 'POST'});
  if (!queryResponse.ok) {
    throw new Error(`VOICEVOX audio_query failed: ${queryResponse.status} ${await queryResponse.text()}`);
  }
  const query = (await queryResponse.json()) as Record<string, unknown>;
  query.speedScale = speedScale;

  const synthesisUrl = new URL('/synthesis', baseUrl);
  synthesisUrl.searchParams.set('speaker', String(speaker));
  const synthesisResponse = await fetch(synthesisUrl, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify(query),
  });
  if (!synthesisResponse.ok) {
    throw new Error(`VOICEVOX synthesis failed: ${synthesisResponse.status} ${await synthesisResponse.text()}`);
  }
  return Buffer.from(await synthesisResponse.arrayBuffer());
}

async function listSpeakers(baseUrl: string): Promise<void> {
  const response = await fetch(new URL('/speakers', baseUrl));
  if (!response.ok) {
    throw new Error(`VOICEVOX speakers failed: ${response.status} ${await response.text()}`);
  }
  const speakers = (await response.json()) as Array<{
    name: string;
    styles: Array<{id: number; name: string}>;
  }>;
  for (const speaker of speakers) {
    for (const style of speaker.styles) {
      console.log(`${style.id}\t${speaker.name}\t${style.name}`);
    }
  }
}

function concatFileLine(path: string): string {
  return `file '${path.replaceAll("'", "'\\''")}'`;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const baseUrl = stringArg(
    args,
    'url',
    process.env.VOICEVOX_URL ?? 'http://127.0.0.1:50021',
  )!;
  if (args.values.get('list-speakers') === true) {
    await listSpeakers(baseUrl);
    return;
  }

  const speaker = numberArg(
    args,
    'speaker',
    process.env.VOICEVOX_SPEAKER ? Number(process.env.VOICEVOX_SPEAKER) : undefined,
  );
  if (speaker === undefined || !Number.isInteger(speaker)) {
    throw new Error('Specify a VOICEVOX style ID with --speaker or VOICEVOX_SPEAKER. Use --list-speakers to inspect available IDs.');
  }
  const speedScale = numberArg(args, 'speed', 1) ?? 1;
  if (speedScale <= 0) throw new Error('--speed must be greater than zero');

  const repositoryRoot = process.cwd();
  const projectPath = resolve(
    repositoryRoot,
    stringArg(args, 'project', 'workspace/project.json')!,
  );
  const workspace = resolve(
    repositoryRoot,
    process.env.BTVS_WORKSPACE ?? 'workspace',
  );
  const cacheDirectory = resolve(workspace, 'audio');
  const outputPath = resolve(workspace, 'public/audio/narration.wav');
  await mkdir(cacheDirectory, {recursive: true});
  await mkdir(dirname(outputPath), {recursive: true});

  const pronunciationPath = resolve(workspace, 'pronunciations.json');
  const pronunciations: Pronunciations = (await exists(pronunciationPath))
    ? (JSON.parse(await readFile(pronunciationPath, 'utf8')) as Pronunciations)
    : {};
  const project = await readVideoProject(projectPath);
  const paddedFiles: string[] = [];

  for (const [index, scene] of project.scenes.entries()) {
    const text = replacePronunciations(scene.narration.trim(), pronunciations);
    if (!text) throw new Error(`Scene ${scene.id} has no narration`);
    const cacheKey = createHash('sha256')
      .update(
        JSON.stringify({
          provider: 'voicevox',
          baseUrl,
          speaker,
          speedScale,
          text,
          lead: project.voice.leadSilenceSeconds,
          tail: project.voice.tailSilenceSeconds,
        }),
      )
      .digest('hex')
      .slice(0, 24);
    const rawPath = resolve(cacheDirectory, `${cacheKey}.raw.wav`);
    const paddedPath = resolve(cacheDirectory, `${cacheKey}.wav`);

    if (!(await exists(paddedPath))) {
      console.log(`[${index + 1}/${project.scenes.length}] Synthesizing ${scene.id}`);
      const audio = await synthesize(baseUrl, speaker, speedScale, text);
      await writeFile(rawPath, audio);
      const speechDuration = await durationSeconds(rawPath);
      const lead = project.voice.leadSilenceSeconds;
      const minimumTail = project.voice.tailSilenceSeconds;
      const total = Math.max(3, speechDuration + lead + minimumTail);
      const tail = Math.max(minimumTail, total - speechDuration - lead);
      await run('ffmpeg', [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        rawPath,
        '-af',
        `adelay=${Math.round(lead * 1000)}:all=1,apad=pad_dur=${tail.toFixed(3)}`,
        '-t',
        total.toFixed(3),
        '-ar',
        '48000',
        '-ac',
        '2',
        '-c:a',
        'pcm_s16le',
        paddedPath,
      ]);
    } else {
      console.log(`[${index + 1}/${project.scenes.length}] Cache hit ${scene.id}`);
    }
    scene.durationSeconds = Number((await durationSeconds(paddedPath)).toFixed(3));
    paddedFiles.push(paddedPath);
  }

  const concatPath = resolve(cacheDirectory, 'concat.txt');
  await writeFile(concatPath, `${paddedFiles.map(concatFileLine).join('\n')}\n`, 'utf8');
  await run('ffmpeg', [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    concatPath,
    '-c:a',
    'pcm_s16le',
    outputPath,
  ]);

  project.voice.provider = 'voicevox';
  project.voice.speaker = speaker;
  project.voice.speedScale = speedScale;
  project.audio = {
    path: '/audio/narration.wav',
    generatedAt: new Date().toISOString(),
    provider: `voicevox:${speaker}`,
  };
  await writeVideoProject(projectPath, project);
  console.log(`Audio: ${outputPath}`);
  console.log(`Project durations updated: ${projectPath}`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
