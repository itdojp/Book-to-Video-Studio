import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateVideoProject} from '../src/generator.ts';
import {parseMarkdown} from '../src/markdown.ts';
import {validateVideoProject} from '../src/schema.ts';

const markdown = `# Book

Intro text.

## Section

A paragraph explaining the section.

- Alpha
- Beta

\`\`\`ts
const value = 1;
\`\`\`
`;

test('generateVideoProject creates an editable, valid project', () => {
  const document = parseMarkdown(markdown, 'book.md');
  const {project} = generateVideoProject(document, {targetMinutes: 1});
  assert.equal(project.title, 'Book');
  assert.equal(project.scenes[0].kind, 'title');
  assert.ok(project.scenes.some(scene => scene.kind === 'bullets'));
  assert.ok(project.scenes.some(scene => scene.kind === 'code'));
  assert.equal(new Set(project.scenes.map(scene => scene.id)).size, project.scenes.length);
  assert.equal(validateVideoProject(project).ok, true);
});

test('generated source references point to the original file', () => {
  const {project} = generateVideoProject(parseMarkdown(markdown, 'book.md'));
  assert.ok(project.scenes.every(scene => scene.source.path === 'book.md'));
  assert.ok(project.scenes.every(scene => scene.source.startLine > 0));
});
