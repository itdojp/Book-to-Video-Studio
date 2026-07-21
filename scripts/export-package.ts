import {resolve} from 'node:path';
import {exportYouTubePackage} from '../packages/core/src/package.ts';
import {readVideoProject} from '../packages/core/src/io.ts';
import {parseArgs, stringArg} from './args.ts';

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const projectPath = resolve(stringArg(args, 'project', 'workspace/project.json')!);
  const project = await readVideoProject(projectPath);
  const output = resolve(
    stringArg(args, 'output', `output/${project.id}`)!,
  );
  const video = stringArg(args, 'video');
  const files = await exportYouTubePackage(project, {
    outputDirectory: output,
    videoPath: video ? resolve(video) : undefined,
  });
  console.log(`Exported ${files.length} files to ${output}`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
