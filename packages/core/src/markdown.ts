export interface FrontMatter {
  [key: string]: string | string[] | boolean | number;
}

export interface BaseBlock {
  startLine: number;
  endLine: number;
}

export interface HeadingBlock extends BaseBlock {
  type: 'heading';
  level: number;
  text: string;
}

export interface ParagraphBlock extends BaseBlock {
  type: 'paragraph';
  text: string;
}

export interface ListBlock extends BaseBlock {
  type: 'list';
  ordered: boolean;
  items: string[];
}

export interface CodeBlock extends BaseBlock {
  type: 'code';
  language: string;
  text: string;
}

export interface ImageBlock extends BaseBlock {
  type: 'image';
  src: string;
  alt: string;
}

export interface SvgBlock extends BaseBlock {
  type: 'svg';
  content: string;
  alt: string;
}

export type BookBlock =
  | HeadingBlock
  | ParagraphBlock
  | ListBlock
  | CodeBlock
  | ImageBlock
  | SvgBlock;

export interface ParsedBookDocument {
  sourcePath: string;
  frontMatter: FrontMatter;
  blocks: BookBlock[];
}

function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$)/g, '$1$2')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseScalar(raw: string): string | boolean | number {
  const value = raw.trim().replace(/^['"]|['"]$/g, '');
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return Number(value);
  return value;
}

function parseFrontMatter(lines: string[]): {
  frontMatter: FrontMatter;
  firstContentIndex: number;
} {
  if (lines[0]?.trim() !== '---') {
    return {frontMatter: {}, firstContentIndex: 0};
  }
  const frontMatter: FrontMatter = {};
  let index = 1;
  while (index < lines.length && lines[index].trim() !== '---') {
    const match = lines[index].match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (match) {
      const [, key, raw] = match;
      if (raw.startsWith('[') && raw.endsWith(']')) {
        frontMatter[key] = raw
          .slice(1, -1)
          .split(',')
          .map(item => String(parseScalar(item)).trim())
          .filter(Boolean);
      } else {
        frontMatter[key] = parseScalar(raw);
      }
    }
    index += 1;
  }
  return {
    frontMatter,
    firstContentIndex: index < lines.length ? index + 1 : index,
  };
}

function imageFromMarkdown(line: string): {src: string; alt: string} | null {
  const match = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+['"][^'"]*['"])?\)$/);
  return match ? {alt: match[1].trim(), src: match[2].trim()} : null;
}

function imageFromHtml(line: string): {src: string; alt: string} | null {
  if (!/<img\b/i.test(line)) return null;
  const src = line.match(/\bsrc=['"]([^'"]+)['"]/i)?.[1];
  if (!src) return null;
  const alt = line.match(/\balt=['"]([^'"]*)['"]/i)?.[1] ?? '';
  return {src, alt};
}

export function parseMarkdown(
  markdown: string,
  sourcePath = 'book.md',
): ParsedBookDocument {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const {frontMatter, firstContentIndex} = parseFrontMatter(lines);
  const blocks: BookBlock[] = [];
  let index = firstContentIndex;

  const isSpecialStart = (line: string): boolean => {
    const trimmed = line.trim();
    return (
      trimmed === '' ||
      /^#{1,6}\s+/.test(line) ||
      /^```/.test(trimmed) ||
      /^[-*+]\s+/.test(trimmed) ||
      /^\d+[.)]\s+/.test(trimmed) ||
      /^<svg\b/i.test(trimmed) ||
      imageFromMarkdown(line) !== null ||
      imageFromHtml(line) !== null
    );
  };

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();
    if (!trimmed) {
      index += 1;
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      blocks.push({
        type: 'heading',
        level: heading[1].length,
        text: cleanInlineMarkdown(heading[2]),
        startLine: index + 1,
        endLine: index + 1,
      });
      index += 1;
      continue;
    }

    if (/^```/.test(trimmed)) {
      const language = trimmed.slice(3).trim();
      const start = index + 1;
      const content: string[] = [];
      index += 1;
      while (index < lines.length && !/^```/.test(lines[index].trim())) {
        content.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({
        type: 'code',
        language,
        text: content.join('\n'),
        startLine: start,
        endLine: index,
      });
      continue;
    }

    if (/^<svg\b/i.test(trimmed)) {
      const start = index + 1;
      const svg: string[] = [];
      while (index < lines.length) {
        svg.push(lines[index]);
        if (/<\/svg>\s*$/i.test(lines[index].trim())) {
          index += 1;
          break;
        }
        index += 1;
      }
      blocks.push({
        type: 'svg',
        content: svg.join('\n'),
        alt: '書籍内の図解',
        startLine: start,
        endLine: index,
      });
      continue;
    }

    const markdownImage = imageFromMarkdown(line);
    const htmlImage = imageFromHtml(line);
    const image = markdownImage ?? htmlImage;
    if (image) {
      blocks.push({
        type: 'image',
        src: image.src,
        alt: cleanInlineMarkdown(image.alt),
        startLine: index + 1,
        endLine: index + 1,
      });
      index += 1;
      continue;
    }

    const unordered = trimmed.match(/^[-*+]\s+(.+)$/);
    const ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (unordered || ordered) {
      const start = index + 1;
      const isOrdered = Boolean(ordered);
      const items: string[] = [];
      while (index < lines.length) {
        const current = lines[index].trim();
        const match = isOrdered
          ? current.match(/^\d+[.)]\s+(.+)$/)
          : current.match(/^[-*+]\s+(.+)$/);
        if (!match) break;
        items.push(cleanInlineMarkdown(match[1]));
        index += 1;
      }
      blocks.push({
        type: 'list',
        ordered: isOrdered,
        items,
        startLine: start,
        endLine: index,
      });
      continue;
    }

    const start = index + 1;
    const paragraph: string[] = [];
    while (index < lines.length && !isSpecialStart(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    if (paragraph.length === 0) {
      paragraph.push(trimmed);
      index += 1;
    }
    const text = cleanInlineMarkdown(paragraph.join(' '));
    if (text) {
      blocks.push({
        type: 'paragraph',
        text,
        startLine: start,
        endLine: index,
      });
    }
  }

  return {sourcePath, frontMatter, blocks};
}
