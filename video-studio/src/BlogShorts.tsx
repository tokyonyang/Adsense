import React from 'react';
import {AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import type {BlogShortProps} from './props';
import {defaultProps} from './props';
import {C, FONT_STACK} from './theme';
import {buildTimeline} from './timeline';
import {hookNumberAt, takeawayCtaAt} from './beats';
import {usePretendard} from './fonts';
import {BrandMark} from './ui';
import {PosterWash, hasPoster} from './poster';
import {HookScene} from './scenes/HookScene';
import {CompareScene} from './scenes/CompareScene';
import {TakeawayScene} from './scenes/TakeawayScene';

/** 밝은 배경 + 아주 옅은 색 번짐 두 개. 장식은 이게 전부다.
 *  posterUrl 이 있으면 그 사진을 크게 흐린 틴트 한 겹만 더 깐다(글자 대비는 흰색 덮개로 유지). */
const Backdrop: React.FC<{poster?: string}> = ({poster}) => (
  <AbsoluteFill
    style={{
      background: `linear-gradient(180deg, ${C.bgTop} 0%, ${C.bg} 100%)`,
    }}
  >
    {poster ? <PosterWash src={poster} /> : null}
    <div
      style={{
        position: 'absolute',
        top: -420,
        right: -340,
        width: 1120,
        height: 1120,
        borderRadius: '50%',
        background: `radial-gradient(circle, rgba(37, 99, 235, 0.10) 0%, rgba(37, 99, 235, 0) 68%)`,
      }}
    />
    <div
      style={{
        position: 'absolute',
        bottom: -460,
        left: -380,
        width: 1040,
        height: 1040,
        borderRadius: '50%',
        background: `radial-gradient(circle, rgba(5, 150, 105, 0.09) 0%, rgba(5, 150, 105, 0) 68%)`,
      }}
    />
  </AbsoluteFill>
);

const TopBar: React.FC<{brand: string; category: string}> = ({brand, category}) => (
  <div
    style={{
      position: 'absolute',
      top: 96,
      left: 88,
      right: 88,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      fontFamily: FONT_STACK,
    }}
  >
    <div style={{display: 'flex', alignItems: 'center', gap: 16}}>
      <BrandMark size={46} />
      <div style={{fontSize: 36, fontWeight: 800, color: C.ink, letterSpacing: -0.8}}>{brand}</div>
    </div>
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        height: 52,
        padding: '0 22px',
        borderRadius: 999,
        background: C.surface,
        border: `1px solid ${C.line}`,
        fontSize: 26,
        fontWeight: 700,
        color: C.inkSoft,
        letterSpacing: -0.4,
      }}
    >
      <div style={{width: 9, height: 9, borderRadius: 5, background: C.blue}} />
      {category}
    </div>
  </div>
);

const BottomAnchor: React.FC<{url: string}> = ({url}) => (
  <div
    style={{
      position: 'absolute',
      bottom: 116,
      left: 0,
      right: 0,
      textAlign: 'center',
      fontFamily: FONT_STACK,
      fontSize: 25,
      fontWeight: 600,
      letterSpacing: 1.6,
      color: 'rgba(11, 18, 32, 0.30)',
    }}
  >
    {url}
  </div>
);

const Progress: React.FC<{total: number}> = ({total}) => {
  const frame = useCurrentFrame();
  const width = interpolate(frame, [0, total], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        bottom: 0,
        width: '100%',
        height: 8,
        background: 'rgba(11, 18, 32, 0.06)',
      }}
    >
      <div
        style={{
          width: `${width}%`,
          height: '100%',
          background: `linear-gradient(90deg, ${C.blue}, ${C.emerald})`,
        }}
      />
    </div>
  );
};

/** 장면별 음성 시작 프레임을 계산해 화면 요소 등장과 나레이션을 맞춘다. */
const makeBeat = (p: BlogShortProps, key: 'hook' | 'compare' | 'takeaway', voiceStart: number, voiceFrames: number) => {
  const text = p.narration?.[key] ?? '';
  return (phrase: string, fallbackRatio = 0.3) => {
    const index = text.indexOf(phrase);
    const ratio = text && index >= 0 ? index / text.length : fallbackRatio;
    return voiceStart + Math.round(ratio * voiceFrames);
  };
};

export const BlogShorts: React.FC<BlogShortProps> = (props) => {
  usePretendard();
  const p: BlogShortProps = {...defaultProps, ...props};
  const timeline = buildTimeline(p);
  const audio = p.audio;
  const frame = useCurrentFrame();

  const hook = timeline.scenes[0];
  const compare = timeline.scenes[1];
  const takeaway = timeline.scenes[2];

  const hookBeat = makeBeat(p, 'hook', hook.voiceStart, hook.voiceFrames);
  const compareBeat = makeBeat(p, 'compare', compare.voiceStart, compare.voiceFrames);
  const takeawayBeat = makeBeat(p, 'takeaway', takeaway.voiceStart, takeaway.voiceFrames);

  const bgmVolume = audio?.bgm?.volume ?? 0;
  const popAt = hook.start + hookNumberAt(hook.frames, hookBeat);
  const chimeAt = takeaway.start + takeawayCtaAt(takeaway.frames, takeawayBeat);

  return (
    <AbsoluteFill style={{backgroundColor: C.bg, fontFamily: FONT_STACK}}>
      <Backdrop poster={hasPoster(p) ? (p.posterUrl as string) : undefined} />
      <TopBar brand={p.brand} category={p.category} />

      {/* 배경 패드 — 음성보다 확실히 아래(-24dB 근처)에 깔린다. */}
      {audio?.bgm ? (
        <Audio
          src={staticFile(audio.bgm.src)}
          loop
          volume={(f) =>
            interpolate(
              f,
              [0, 24, timeline.total - 50, timeline.total],
              [0, bgmVolume, bgmVolume, 0],
              {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
            )
          }
        />
      ) : null}

      <Sequence name="Hook" from={hook.start} durationInFrames={hook.frames} layout="none">
        <HookScene p={p} dur={hook.frames} at={hookBeat} />
      </Sequence>
      <Sequence name="Compare" from={compare.start} durationInFrames={compare.frames} layout="none">
        <CompareScene p={p} dur={compare.frames} at={compareBeat} />
      </Sequence>
      <Sequence
        name="Takeaway"
        from={takeaway.start}
        durationInFrames={takeaway.frames}
        layout="none"
      >
        <TakeawayScene p={p} dur={takeaway.frames} at={takeawayBeat} />
      </Sequence>

      {/* 나레이션 */}
      {audio?.voice?.map((clip, i) => {
        const scene = timeline.scenes[i];
        if (!scene) {
          return null;
        }
        return (
          <Sequence
            key={clip.src}
            name={`Voice ${i + 1}`}
            from={scene.start + scene.voiceStart}
            durationInFrames={scene.voiceFrames + 2}
            layout="none"
          >
            <Audio src={staticFile(clip.src)} volume={1} />
          </Sequence>
        );
      })}

      {/* 장면 전환 효과음 — 두 번째, 세 번째 장면이 바뀔 때만 */}
      {audio?.sfx?.transition
        ? [compare, takeaway].map((scene) => (
            <Sequence
              key={`whoosh-${scene.key}`}
              from={Math.max(0, scene.start - 8)}
              durationInFrames={30}
              layout="none"
            >
              <Audio
                src={staticFile(audio.sfx!.transition!.src)}
                volume={audio.sfx!.transition!.volume}
              />
            </Sequence>
          ))
        : null}

      {/* 큰 숫자 등장에는 짧은 톡, 마무리에는 옅은 벨 */}
      {audio?.sfx?.pop ? (
        <Sequence from={popAt} durationInFrames={12} layout="none">
          <Audio src={staticFile(audio.sfx.pop.src)} volume={audio.sfx.pop.volume} />
        </Sequence>
      ) : null}
      {audio?.sfx?.chime ? (
        <Sequence from={chimeAt} durationInFrames={40} layout="none">
          <Audio src={staticFile(audio.sfx.chime.src)} volume={audio.sfx.chime.volume} />
        </Sequence>
      ) : null}

      {frame < takeaway.start ? <BottomAnchor url={p.url} /> : null}
      <Progress total={timeline.total} />
    </AbsoluteFill>
  );
};
