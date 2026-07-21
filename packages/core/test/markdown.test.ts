import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseMarkdown} from '../src/markdown.ts';

const source = `---
title: Sample
---
# Heading

Paragraph with **bold** and [link](https://example.com).

- one
- two

\`\`\`bash
echo ok
\`\`\`

<svg><script>alert(1)</script></svg>
`;

test('parseMarkdown extracts structured blocks and source lines', () => {
  const document = parseMarkdown(source, 'chapter.md');
  assert.equal(document.frontMatter.title, 'Sample');
  assert.deepEqual(
    document.blocks.map(block => block.type),
    ['heading', 'paragraph', 'list', 'code', 'svg'],
  );
  const paragraph = document.blocks[1];
  assert.equal(paragraph.type, 'paragraph');
  if (paragraph.type === 'paragraph') {
    assert.equal(paragraph.text, 'Paragraph with bold and link.');
    assert.equal(paragraph.startLine, 6);
  }
});
