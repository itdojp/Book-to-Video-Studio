import {createHash} from 'node:crypto';
import {access, copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {basename, dirname, extname, relative, resolve} from 'node:path';
import {generateVideoProject} from '../packages/core/src/generator.ts';
import {writeVideoProject} from '../packages/core/src/io.ts';
import {parseMarkdown} from '../packages/core/src/markdown.ts';
import {resolveWithinRoot} from '../packages/core/src/security.ts';
import {parseArgs, numberArg, stringArg} from './args.ts';

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const repositoryRoot = process.cwd();
  const sourceRoot = resolve(
    repositoryRoot,
    process.env.BTVS_SOURCE_ROOT ?? 'workspace/sources',
  );
  const workspace = resolve(
    repositoryRoot,
    process.env.BTVS_WORKSPACE ?? 'workspace',
  );
  const sourceArgument = stringArg(args, 'source');
  if (!sourceArgument) {
    throw new Error('Usage: npm run import -- --source <path> [--target-minutes 8]');
  }
  const sourcePath = resolveWithinRoot(sourceRoot, sourceArgument);
  const outputPath = resolve(
    repositoryRoot,
    stringArg(args, 'output', 'workspace/project.json')!,
  );
  const markdown = await readFile(sourcePath, 'utf8');
  const sourceDisplayPath = relative(sourceRoot, sourcePath).replaceAll('\\', '/');
  const document = parseMarkdown(markdown, sourceDisplayPath);
  const {project, assets} = generateVideoProject(document, {
    title: stringArg(args, 'title'),
    projectId: stringArg(args, 'id'),
    targetMinutes: numberArg(args, 'target-minutes'),
  });
  project.source.root = process.env.BTVS_SOURCE_ROOT ?? 'workspace/sources';

  const publicRoot = resolve(workspace, 'public');
  for (const asset of assets) {
    const destination = resolve(publicRoot, asset.path);
    await mkdir(dirname(destination), {recursive: true});
    await writeFile(destination, asset.content, 'utf8');
  }

  for (const scene of project.scenes) {
    const asset = scene.visual?.asset;
    if (!asset || asset.startsWith('assets/generated-') || /^https?:\/\//i.test(asset)) {
      continue;
    }
    const original = resolveWithinRoot(sourceRoot, resolve(dirname(sourcePath), asset));
    if (!(await exists(original))) continue;
    const digest = createHash('sha256')
      .update(`${sourceDisplayPath}:${asset}`)
      .digest('hex')
      .slice(0, 12);
    const targetName = `${digest}-${basename(asset)}`;
    const relativeTarget = `assets/${targetName}`;
    const destination = resolve(publicRoot, relativeTarget);
    await mkdir(dirname(destination), {recursive: true});
    await copyFile(original, destination);
    scene.visual!.asset = relativeTarget;
  }

  await writeVideoProject(outputPath, project);
  const duration = project.scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);
  console.log(`Imported: ${sourceDisplayPath}`);
  console.log(`Project: ${outputPath}`);
  console.log(`Scenes: ${project.scenes.length}`);
  console.log(`Estimated duration: ${(duration / 60).toFixed(1)} minutes`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
