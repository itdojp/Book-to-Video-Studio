const state = {
  project: null,
  sources: [],
  selectedSceneIndex: -1,
  motionCanvasUrl: 'http://127.0.0.1:9000',
};

const elements = Object.fromEntries(
  [...document.querySelectorAll('[id]')].map(element => [element.id, element]),
);

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? {'content-type': 'application/json'} : {}),
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `${response.status} ${response.statusText}`);
  return body;
}

function setStatus(message, isError = false) {
  elements['status-text'].textContent = message;
  elements['status-text'].style.color = isError ? '#fda4af' : '';
}

function durationText(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function projectDuration() {
  return state.project?.scenes.reduce((sum, scene) => sum + Number(scene.durationSeconds || 0), 0) || 0;
}

function renderSourceOptions() {
  elements['source-select'].replaceChildren();
  for (const source of state.sources) {
    const option = document.createElement('option');
    option.value = source;
    option.textContent = source;
    elements['source-select'].append(option);
  }
  if (!state.sources.length) {
    const option = document.createElement('option');
    option.textContent = 'Markdown ファイルがありません';
    option.disabled = true;
    elements['source-select'].append(option);
  }
}

function renderProjectHeader() {
  if (!state.project) {
    elements['project-title'].textContent = 'シーン';
    elements['project-summary'].textContent = '';
    return;
  }
  elements['project-title'].textContent = state.project.title;
  elements['project-summary'].textContent = `${state.project.scenes.length} scenes / ${durationText(projectDuration())}`;
  elements['source-path'].textContent = state.project.source.path;
}

function renderSceneList() {
  const list = elements['scene-list'];
  list.replaceChildren();
  if (!state.project) return;
  state.project.scenes.forEach((scene, index) => {
    const button = document.createElement('button');
    button.className = `scene-card${index === state.selectedSceneIndex ? ' selected' : ''}`;
    button.dataset.index = String(index);

    const number = document.createElement('span');
    number.className = 'scene-number';
    number.textContent = String(index + 1).padStart(2, '0');

    const text = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = scene.title || '(untitled)';
    const kind = document.createElement('small');
    kind.textContent = scene.kind;
    text.append(title, kind);

    const duration = document.createElement('span');
    duration.className = 'scene-duration';
    duration.textContent = `${Number(scene.durationSeconds).toFixed(1)}s`;
    button.append(number, text, duration);
    list.append(button);
  });
}

function createPreviewElement(scene) {
  const fragment = document.createDocumentFragment();
  const label = document.createElement('div');
  label.className = 'preview-label';
  label.textContent = scene.kind;
  fragment.append(label);

  const title = document.createElement('h3');
  title.textContent = scene.title;
  fragment.append(title);

  if (scene.kind === 'diagram' && scene.visual?.asset) {
    const image = document.createElement('img');
    image.alt = scene.visual.alt || scene.title;
    image.src = /^https?:\/\//.test(scene.visual.asset)
      ? scene.visual.asset
      : `/workspace/${scene.visual.asset.replace(/^\//, '')}`;
    fragment.append(image);
  } else if (scene.kind === 'code' && scene.code?.text) {
    const pre = document.createElement('pre');
    const code = document.createElement('code');
    code.textContent = scene.code.text;
    pre.append(code);
    fragment.append(pre);
  } else if (scene.bullets?.length) {
    const list = document.createElement('ul');
    for (const item of scene.bullets) {
      const listItem = document.createElement('li');
      listItem.textContent = item;
      list.append(listItem);
    }
    fragment.append(list);
  } else if (scene.body) {
    const paragraph = document.createElement('p');
    paragraph.textContent = scene.body;
    fragment.append(paragraph);
  }
  return fragment;
}

function renderPreview() {
  const preview = elements['video-preview'];
  preview.replaceChildren();
  const scene = state.project?.scenes[state.selectedSceneIndex];
  if (!scene) return;
  const theme = state.project.theme;
  preview.style.background = theme.background;
  preview.style.color = theme.foreground;
  preview.append(createPreviewElement(scene));
}

function updateSceneFromForm() {
  const scene = state.project?.scenes[state.selectedSceneIndex];
  if (!scene) return;
  scene.kind = elements['scene-kind'].value;
  scene.durationSeconds = Math.max(1, Number(elements['scene-duration'].value) || 1);
  scene.title = elements['scene-title'].value;
  scene.narration = elements['scene-narration'].value;
  scene.body = elements['scene-body'].value || undefined;
  const bullets = elements['scene-bullets'].value
    .split('\n')
    .map(value => value.trim())
    .filter(Boolean);
  scene.bullets = bullets.length ? bullets : undefined;
  const code = elements['scene-code'].value;
  scene.code = code
    ? {...(scene.code || {language: 'text'}), text: code}
    : undefined;
  const asset = elements['scene-asset'].value.trim();
  scene.visual = asset
    ? {...(scene.visual || {fit: 'contain'}), asset}
    : undefined;
  renderSceneList();
  renderProjectHeader();
  renderPreview();
}

function renderEditor() {
  const scene = state.project?.scenes[state.selectedSceneIndex];
  elements['empty-editor'].hidden = Boolean(scene);
  elements['scene-editor'].hidden = !scene;
  if (!scene) return;
  elements['scene-kind'].value = scene.kind;
  elements['scene-duration'].value = scene.durationSeconds;
  elements['scene-title'].value = scene.title;
  elements['scene-narration'].value = scene.narration;
  elements['scene-body'].value = scene.body || '';
  elements['scene-bullets'].value = (scene.bullets || []).join('\n');
  elements['scene-code'].value = scene.code?.text || '';
  elements['scene-asset'].value = scene.visual?.asset || '';
  elements['source-reference'].textContent = `${scene.source.path}:${scene.source.startLine}-${scene.source.endLine} / ${scene.source.headingPath.join(' > ')}`;
  elements['move-up'].disabled = state.selectedSceneIndex <= 0;
  elements['move-down'].disabled = state.selectedSceneIndex >= state.project.scenes.length - 1;
  renderPreview();
}

function selectScene(index) {
  state.selectedSceneIndex = index;
  renderSceneList();
  renderEditor();
}

async function loadSource(path) {
  if (!path) return;
  const result = await api(`/api/source?path=${encodeURIComponent(path)}`);
  elements['source-content'].textContent = result.content;
  elements['source-path'].textContent = path;
}

async function loadProject() {
  try {
    state.project = await api('/api/project');
    state.selectedSceneIndex = state.project.scenes.length ? 0 : -1;
  } catch (error) {
    if (!String(error.message).includes('No project')) throw error;
    state.project = null;
    state.selectedSceneIndex = -1;
  }
  renderProjectHeader();
  renderSceneList();
  renderEditor();
}

async function initialize() {
  try {
    const [status, sources] = await Promise.all([api('/api/status'), api('/api/sources')]);
    state.motionCanvasUrl = status.motionCanvasUrl;
    state.sources = sources.sources;
    renderSourceOptions();
    await loadProject();
    const selected = state.project?.source.path || state.sources[0];
    if (selected && state.sources.includes(selected)) {
      elements['source-select'].value = selected;
      await loadSource(selected);
    }
    setStatus('準備完了');
  } catch (error) {
    setStatus(error.message, true);
  }
}

elements['source-select'].addEventListener('change', event => {
  loadSource(event.target.value).catch(error => setStatus(error.message, true));
});

elements['import-source'].addEventListener('click', async () => {
  const sourcePath = elements['source-select'].value;
  if (!sourcePath) return;
  try {
    setStatus('取り込み中');
    state.project = await api('/api/import', {
      method: 'POST',
      body: JSON.stringify({
        sourcePath,
        targetMinutes: Number(elements['target-minutes'].value) || undefined,
      }),
    });
    state.selectedSceneIndex = 0;
    renderProjectHeader();
    renderSceneList();
    renderEditor();
    await loadSource(sourcePath);
    setStatus('取り込み完了');
  } catch (error) {
    setStatus(error.message, true);
  }
});

elements['scene-list'].addEventListener('click', event => {
  const card = event.target.closest('.scene-card');
  if (card) selectScene(Number(card.dataset.index));
});

elements['scene-form'].addEventListener('input', updateSceneFromForm);

elements['save-project'].addEventListener('click', async () => {
  if (!state.project) return;
  try {
    setStatus('保存中');
    await api('/api/project', {method: 'PUT', body: JSON.stringify(state.project)});
    setStatus('保存しました');
  } catch (error) {
    setStatus(error.message, true);
  }
});

elements['add-scene'].addEventListener('click', () => {
  if (!state.project) return;
  const source = state.project.scenes.at(-1)?.source || {
    path: state.project.source.path,
    startLine: 1,
    endLine: 1,
    headingPath: [],
  };
  const index = state.project.scenes.length;
  state.project.scenes.push({
    id: `scene-${String(index + 1).padStart(3, '0')}-manual-${Date.now().toString(36)}`,
    kind: 'section',
    title: '新しいシーン',
    narration: '',
    body: '',
    durationSeconds: 5,
    source: structuredClone(source),
  });
  selectScene(index);
});

function moveScene(offset) {
  const next = state.selectedSceneIndex + offset;
  if (!state.project || next < 0 || next >= state.project.scenes.length) return;
  const [scene] = state.project.scenes.splice(state.selectedSceneIndex, 1);
  state.project.scenes.splice(next, 0, scene);
  selectScene(next);
}

elements['move-up'].addEventListener('click', () => moveScene(-1));
elements['move-down'].addEventListener('click', () => moveScene(1));

elements['duplicate-scene'].addEventListener('click', () => {
  const scene = state.project?.scenes[state.selectedSceneIndex];
  if (!scene) return;
  const duplicate = structuredClone(scene);
  duplicate.id = `${scene.id}-copy-${Date.now().toString(36)}`;
  state.project.scenes.splice(state.selectedSceneIndex + 1, 0, duplicate);
  selectScene(state.selectedSceneIndex + 1);
});

elements['delete-scene'].addEventListener('click', () => {
  if (!state.project || state.selectedSceneIndex < 0) return;
  state.project.scenes.splice(state.selectedSceneIndex, 1);
  state.selectedSceneIndex = Math.min(state.selectedSceneIndex, state.project.scenes.length - 1);
  renderProjectHeader();
  renderSceneList();
  renderEditor();
});

elements['open-motion-canvas'].addEventListener('click', () => {
  window.open(state.motionCanvasUrl, '_blank', 'noopener,noreferrer');
});

elements['export-package'].addEventListener('click', async () => {
  if (!state.project) return;
  try {
    setStatus('書き出し中');
    await api('/api/project', {method: 'PUT', body: JSON.stringify(state.project)});
    const result = await api('/api/export', {method: 'POST', body: '{}'});
    elements['export-result'].textContent = result.output;
    elements['export-dialog'].showModal();
    setStatus('投稿パッケージを出力しました');
  } catch (error) {
    setStatus(error.message, true);
  }
});

initialize();
