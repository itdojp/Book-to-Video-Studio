import {createHash} from 'node:crypto';
import {createServer, type IncomingMessage, type ServerResponse} from 'node:http';
import {access, copyFile, mkdir, readFile, readdir, stat, writeFile} from 'node:fs/promises';
import {basename, dirname, extname, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {exportYouTubePackage} from '../../packages/core/src/package.ts';
import {generateVideoProject} from '../../packages/core/src/generator.ts';
import {readVideoProject, writeVideoProject} from '../../packages/core/src/io.ts';
import {parseMarkdown} from '../../packages/core/src/markdown.ts';
import {assertVideoProject, projectDurationSeconds} from '../../packages/core/src/schema.ts';
import {resolveWithinRoot} from '../../packages/core/src/security.ts';

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(currentDirectory, '../..');
const publicDirectory = resolve(currentDirectory, 'public');
const workspace = resolve(
  repositoryRoot,
  process.env.BTVS_WORKSPACE ?? 'workspace',
);
const sourceRoot = resolve(
  repositoryRoot,
  process.env.BTVS_SOURCE_ROOT ?? 'workspace/sources',
);
const projectPath = resolve(workspace, 'project.json');
const workspacePublic = resolve(workspace, 'public');
const host = process.env.BTVS_HOST ?? '127.0.0.1';
const port = Number(process.env.BTVS_PORT ?? 8787);

const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
};

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function securityHeaders(response: ServerResponse): void {
  response.setHeader('x-content-type-options', 'nosniff');
  response.setHeader('x-frame-options', 'DENY');
  response.setHeader('referrer-policy', 'no-referrer');
  response.setHeader(
    'content-security-policy',
    "default-src 'self'; img-src 'self' data: https:; media-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'",
  );
}

function sendJson(response: ServerResponse, status: number, value: unknown): void {
  securityHeaders(response);
  response.statusCode = status;
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.end(`${JSON.stringify(value, null, 2)}\n`);
}

function sendError(response: ServerResponse, status: number, error: unknown): void {
  sendJson(response, status, {
    error: error instanceof Error ? error.message : String(error),
  });
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 5 * 1024 * 1024) throw new Error('Request body exceeds 5 MiB');
    chunks.push(buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

async function serveFile(
  response: ServerResponse,
  root: string,
  requestedPath: string,
): Promise<void> {
  const path = resolveWithinRoot(root, requestedPath);
  const information = await stat(path);
  if (!information.isFile()) throw new Error('Not a file');
  securityHeaders(response);
  response.statusCode = 200;
  response.setHeader(
    'content-type',
    MIME_TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
  );
  response.end(await readFile(path));
}

async function listMarkdownFiles(root: string): Promise<string[]> {
  const result: string[] = [];
  async function walk(directory: string): Promise<void> {
    for (const entry of await readdir(directory, {withFileTypes: true})) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
      } else if (/\.(md|markdown|mdx)$/i.test(entry.name)) {
        result.push(relative(root, path).replaceAll('\\', '/'));
      }
    }
  }
  if (await exists(root)) await walk(root);
  return result.sort((left, right) => left.localeCompare(right, 'ja'));
}

async function importSource(sourceArgument: string, targetMinutes?: number): Promise<void> {
  const sourcePath = resolveWithinRoot(sourceRoot, sourceArgument);
  const markdown = await readFile(sourcePath, 'utf8');
  const displayPath = relative(sourceRoot, sourcePath).replaceAll('\\', '/');
  const {project, assets} = generateVideoProject(
    parseMarkdown(markdown, displayPath),
    {targetMinutes},
  );
  project.source.root = process.env.BTVS_SOURCE_ROOT ?? 'workspace/sources';

  for (const asset of assets) {
    const destination = resolveWithinRoot(workspacePublic, asset.path);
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
      .update(`${displayPath}:${asset}`)
      .digest('hex')
      .slice(0, 12);
    const target = `assets/${digest}-${basename(asset)}`;
    const destination = resolveWithinRoot(workspacePublic, target);
    await mkdir(dirname(destination), {recursive: true});
    await copyFile(original, destination);
    scene.visual!.asset = target;
  }

  await writeVideoProject(projectPath, project);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const server = createServer(async (request, response) => {
  try {
    const method = request.method ?? 'GET';
    const url = new URL(request.url ?? '/', `http://${host}:${port}`);

    if (method === 'GET' && url.pathname === '/api/status') {
      const project = (await exists(projectPath)) ? await readVideoProject(projectPath) : null;
      sendJson(response, 200, {
        version: '0.1.0',
        sourceRoot,
        projectPath,
        motionCanvasUrl: 'http://127.0.0.1:9000',
        project: project
          ? {
              id: project.id,
              title: project.title,
              scenes: project.scenes.length,
              durationSeconds: projectDurationSeconds(project),
            }
          : null,
      });
      return;
    }

    if (method === 'GET' && url.pathname === '/api/sources') {
      sendJson(response, 200, {sources: await listMarkdownFiles(sourceRoot)});
      return;
    }

    if (method === 'GET' && url.pathname === '/api/source') {
      const source = url.searchParams.get('path');
      if (!source) throw new Error('path query parameter is required');
      const path = resolveWithinRoot(sourceRoot, source);
      sendJson(response, 200, {path: source, content: await readFile(path, 'utf8')});
      return;
    }

    if (method === 'GET' && url.pathname === '/api/project') {
      if (!(await exists(projectPath))) {
        sendJson(response, 404, {error: 'No project has been imported'});
        return;
      }
      sendJson(response, 200, await readVideoProject(projectPath));
      return;
    }

    if (method === 'PUT' && url.pathname === '/api/project') {
      const body = await readJsonBody(request);
      assertVideoProject(body);
      await writeVideoProject(projectPath, body);
      sendJson(response, 200, {ok: true});
      return;
    }

    if (method === 'POST' && url.pathname === '/api/import') {
      const body = await readJsonBody(request);
      if (!isRecord(body) || typeof body.sourcePath !== 'string') {
        throw new Error('sourcePath is required');
      }
      const targetMinutes =
        typeof body.targetMinutes === 'number' ? body.targetMinutes : undefined;
      await importSource(body.sourcePath, targetMinutes);
      sendJson(response, 200, await readVideoProject(projectPath));
      return;
    }

    if (method === 'POST' && url.pathname === '/api/export') {
      const body = await readJsonBody(request);
      const project = await readVideoProject(projectPath);
      const outputArgument =
        isRecord(body) && typeof body.output === 'string'
          ? body.output
          : `output/${project.id}`;
      const output = resolveWithinRoot(repositoryRoot, outputArgument);
      const video =
        isRecord(body) && typeof body.videoPath === 'string'
          ? resolveWithinRoot(repositoryRoot, body.videoPath)
          : undefined;
      const files = await exportYouTubePackage(project, {
        outputDirectory: output,
        videoPath: video,
      });
      sendJson(response, 200, {output, files});
      return;
    }

    if (method === 'GET' && url.pathname.startsWith('/workspace/')) {
      await serveFile(response, workspacePublic, url.pathname.slice('/workspace/'.length));
      return;
    }

    if (method === 'GET') {
      const requested = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      await serveFile(response, publicDirectory, requested);
      return;
    }

    sendJson(response, 404, {error: 'Not found'});
  } catch (error) {
    const status = error instanceof SyntaxError ? 400 : 500;
    sendError(response, status, error);
  }
});

server.listen(port, host, () => {
  console.log(`Book-to-Video Studio: http://${host}:${port}`);
  console.log(`Source root: ${sourceRoot}`);
  console.log(`Project: ${projectPath}`);
});
