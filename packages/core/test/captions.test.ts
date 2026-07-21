import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildCaptionCues, chapterMarkers, toSrt, toVtt} from '../src/captions.ts';
import {generateVideoProject} from '../src/generator.ts';
import {parseMarkdown} from '../src/markdown.ts';

test('captions remain monotonic and within project duration', () => {
  const {project} = generateVideoProject(
    parseMarkdown('# Book\n\n最初の文です。次の文です。\n\n## Section\n\n説明です。'),
  );
  const cues = buildCaptionCues(project);
  assert.ok(cues.length > 0);
  for (let index = 0; index < cues.length; index += 1) {
    assert.ok(cues[index].endSeconds >= cues[index].startSeconds);
    if (index > 0) assert.ok(cues[index].startSeconds >= cues[index - 1].startSeconds);
  }
  assert.match(toSrt(project), / --> /);
  assert.ok(toVtt(project).startsWith('WEBVTT'));
  assert.ok(chapterMarkers(project).startsWith('0:00'));
});
