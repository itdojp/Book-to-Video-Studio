import {makeProject} from '@motion-canvas/core';
import type {VideoProject} from '../../../packages/core/src/schema';
import projectData from '../../../workspace/project.json';
import book from './scenes/book?scene';

const project = projectData as VideoProject;

export default makeProject({
  scenes: [book],
  ...(project.audio?.path ? {audio: project.audio.path} : {}),
});
