import {Img, Layout, Rect, Txt, makeScene2D} from '@motion-canvas/2d';
import {createRef, waitFor} from '@motion-canvas/core';
import type {VideoProject, VideoScene} from '../../../../packages/core/src/schema';
import projectData from '../../../../workspace/project.json';

const project = projectData as VideoProject;

function assetUrl(asset: string): string {
  if (/^https?:\/\//i.test(asset)) return asset;
  return asset.startsWith('/') ? asset : `/${asset}`;
}

function titleBlock(scene: VideoScene) {
  return (
    <Layout layout direction={'column'} gap={28} width={1580}>
      <Txt
        text={scene.kind.toUpperCase()}
        fill={project.theme.accent}
        fontFamily={project.theme.fontFamily}
        fontSize={30}
        fontWeight={700}
        letterSpacing={5}
      />
      <Txt
        text={scene.title}
        fill={project.theme.foreground}
        fontFamily={project.theme.fontFamily}
        fontSize={scene.kind === 'title' ? 92 : 68}
        fontWeight={700}
        lineHeight={1.25}
        textWrap
        width={1580}
      />
    </Layout>
  );
}

function bodyBlock(scene: VideoScene) {
  if (scene.kind === 'diagram' && scene.visual?.asset) {
    return (
      <Rect
        layout
        width={1580}
        height={620}
        alignItems={'center'}
        justifyContent={'center'}
        radius={24}
        fill={project.theme.surface}
        padding={30}
      >
        <Img src={assetUrl(scene.visual.asset)} height={560} />
      </Rect>
    );
  }

  if (scene.kind === 'code' && scene.code?.text) {
    return (
      <Rect
        layout
        width={1580}
        maxHeight={600}
        radius={24}
        fill={'#020617'}
        padding={40}
      >
        <Txt
          text={scene.code.text}
          fill={project.theme.foreground}
          fontFamily={project.theme.codeFontFamily}
          fontSize={34}
          lineHeight={1.45}
          textWrap
          width={1500}
        />
      </Rect>
    );
  }

  if (scene.bullets?.length) {
    return (
      <Layout layout direction={'column'} gap={24} width={1500}>
        {scene.bullets.slice(0, 7).map((bullet, index) => (
          <Layout key={`${scene.id}-${index}`} layout direction={'row'} gap={24}>
            <Txt
              text={'●'}
              fill={project.theme.accent}
              fontFamily={project.theme.fontFamily}
              fontSize={34}
            />
            <Txt
              text={bullet}
              fill={project.theme.muted}
              fontFamily={project.theme.fontFamily}
              fontSize={42}
              lineHeight={1.45}
              textWrap
              width={1420}
            />
          </Layout>
        ))}
      </Layout>
    );
  }

  const body = scene.body || scene.narration;
  return (
    <Txt
      text={body}
      fill={project.theme.muted}
      fontFamily={project.theme.fontFamily}
      fontSize={44}
      lineHeight={1.55}
      textWrap
      width={1500}
    />
  );
}

export default makeScene2D(function* (view) {
  for (const scene of project.scenes) {
    const root = createRef<Rect>();
    view.add(
      <Rect
        ref={root}
        layout
        direction={'column'}
        justifyContent={'center'}
        gap={58}
        width={project.video.width}
        height={project.video.height}
        padding={[90, 170]}
        fill={project.theme.background}
        opacity={0}
      >
        {titleBlock(scene)}
        {scene.kind === 'title' && scene.body ? (
          <Txt
            text={scene.body}
            fill={project.theme.muted}
            fontFamily={project.theme.fontFamily}
            fontSize={40}
            lineHeight={1.5}
            textWrap
            width={1500}
          />
        ) : scene.kind === 'title' ? null : (
          bodyBlock(scene)
        )}
      </Rect>,
    );

    const transition = Math.min(0.45, scene.durationSeconds / 4);
    yield* root().opacity(1, transition);
    yield* waitFor(Math.max(0.1, scene.durationSeconds - transition * 2));
    yield* root().opacity(0, transition);
    view.removeChildren();
  }
});
