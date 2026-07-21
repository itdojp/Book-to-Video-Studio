import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resolveWithinRoot, sanitizeSvg} from '../src/security.ts';

test('resolveWithinRoot rejects path traversal', () => {
  assert.throws(() => resolveWithinRoot('/tmp/books', '../secret.md'));
  assert.equal(resolveWithinRoot('/tmp/books', 'chapter.md'), '/tmp/books/chapter.md');
});

test('sanitizeSvg removes active content', () => {
  const sanitized = sanitizeSvg(
    '<svg onload="run()"><script>alert(1)</script><a href="javascript:run()">x</a></svg>',
  );
  assert.doesNotMatch(sanitized, /script/i);
  assert.doesNotMatch(sanitized, /onload/i);
  assert.doesNotMatch(sanitized, /javascript:/i);
});
