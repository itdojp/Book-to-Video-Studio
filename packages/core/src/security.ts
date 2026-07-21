import {resolve, sep} from 'node:path';

export function resolveWithinRoot(root: string, candidate: string): string {
  const normalizedRoot = resolve(root);
  const resolved = resolve(normalizedRoot, candidate);
  if (resolved !== normalizedRoot && !resolved.startsWith(`${normalizedRoot}${sep}`)) {
    throw new Error(`Path escapes source root: ${candidate}`);
  }
  return resolved;
}

export function sanitizeSvg(svg: string): string {
  return svg
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/\s(?:href|xlink:href)\s*=\s*(['"])(?:https?:|javascript:|data:text\/html)[\s\S]*?\1/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '');
}
