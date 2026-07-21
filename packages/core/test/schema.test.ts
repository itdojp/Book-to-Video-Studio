import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateVideoProject} from '../src/generator.ts';
import {parseMarkdown} from '../src/markdown.ts';
import {validateVideoProject} from '../src/schema.ts';

test('validation rejects duplicate scene identifiers', () => {
  const {project} = generateVideoProject(parseMarkdown('# Book\n\nText.'));
  project.scenes.push({...project.scenes[0]});
  const result = validateVideoProject(project);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some(issue => issue.message === 'must be unique'));
});
