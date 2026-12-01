import React from 'react';
import {AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import type {BlogShortProps} from './props';
import {defaultProps} from './props';
import {C, FONT_STACK, HERO} from './theme';
import {buildTimeline} from './timeline';
import {hookNumberAt, takeawayCtaAt} from './beats';
import {usePretendard} from './fonts';
import {BrandMark, clamp01} from './ui';
import {PosterWash, hasPoster, heroOpacity} from './poster';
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

const TopBar: React.FC<{
  brand: string;
  category: string;
  /** 포스터 히어로(어두운 배경) 위에 얹는 밝은 버전 */
  onDark?: boolean;
  opacity?: number;
}> = ({brand, category, onDark, opacity = 1}) => (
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
      opacity,
    }}
  >
    <div style={{display: 'flex', alignItems: 'center', gap: 16}}>
      <BrandMark size={46} onDark={onDark} />
      <div
        style={{
          fontSize: 36,
          fontWeight: 800,
          color: onDark ? HERO.ink : C.ink,
          letterSpacing: -0.8,
          textShadow: onDark ? '0 2px 14px rgba(0, 0, 0, 0.55)' : undefined,
        }}
      >
        {brand}
      </div>
    </div>
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        height: 52,
        padding: '0 22px',
        borderRadius: 999,
        background: onDark ? 'rgba(10, 14, 22, 0.42)' : C.surface,
        border: onDark ? `1px solid ${HERO.glassLine}` : `1px solid ${C.line}`,
        fontSize: 26,
        fontWeight: 700,
        color: onDark ? HERO.inkSoft : C.inkSoft,
        letterSpacing: -0.4,
      }}
    >
      <div
        style={{
          width: 9,
          height: 9,
          borderRadius: 5,
          background: onDark ? HERO.accent : C.blue,
        }}
      />
      {category}
    </div>
  </div>
);

const BottomAnchor: React.FC<{url: string; opacity?: number}> = ({url, opacity = 1}) => (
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
      opacity,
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

  // 포스터 히어로는 1장면에서만.
  // 장면이 빠져나가는 마지막 10프레임에 맞춰 TopBar·블로그 주소 줄을 교차 페이드한다.
  const heroFade = hasPoster(p) ? heroOpacity(frame - hook.start, hook.frames) : 0;

  // 포스터 캡션(1장면 아래)과 블로그 주소가 같은 자리라, 히어로가 있는 동안 주소는 감춘다.
  // 히어로가 빠져나간 뒤 비교 장면 앞 8프레임에서 살짝 나타난다.
  const anchorOpacity = hasPoster(p) ? clamp01((frame - compare.start) / 8) : 1;

  return (
    <AbsoluteFill style={{backgroundColor: C.bg, fontFamily: FONT_STACK}}>
      <Backdrop poster={hasPoster(p) ? (p.posterUrl as string) : undefined} />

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

      {/* 장면 위에 올린다 — 포스터 히어로가 화면 끝까지 덮으므로 브랜드 줄은 히어로보다 위층에 있어야 한다.
          히어로 구간에서는 밝은 버전, 라이트 장면에서는 기존 버전이 같은 자리에서 교차 페이드된다. */}
      <TopBar brand={p.brand} category={p.category} opacity={1 - heroFade} />
      {heroFade > 0 ? (
        <TopBar brand={p.brand} category={p.category} onDark opacity={heroFade} />
      ) : null}

      {frame < takeaway.start ? <BottomAnchor url={p.url} opacity={anchorOpacity} /> : null}
      <Progress total={timeline.total} />
    </AbsoluteFill>
  );
};
