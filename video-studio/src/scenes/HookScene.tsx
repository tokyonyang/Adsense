import React from 'react';
import {spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {C} from '../theme';
import {Kicker, Reveal, SceneShell, clamp01, ease} from '../ui';
import {hookNumberAt, hookSubAt} from '../beats';
import {PosterCard, hasPoster} from '../poster';
import type {SceneProps} from './types';

export const HookScene: React.FC<SceneProps> = ({p, dur, at}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const numberAt = hookNumberAt(dur, at);
  const subAt = hookSubAt(dur, at);

  // 포스터 카드가 있으면 세로 공간을 카드에 내주려고 글자 크기/여백만 조금 줄인다.
  // (posterUrl 이 없으면 아래 값은 전부 예전과 동일하다.)
  const poster = hasPoster(p);

  const pop = spring({
    frame: frame - numberAt,
    fps,
    config: {damping: 200, stiffness: 90, mass: 1},
  });

  return (
    // 포스터가 있을 때만 위 여백을 조금 넓힌다 — 상단 브랜드 줄과 겹치지 않게.
    <SceneShell dur={dur} padding={poster ? '206px 88px 150px' : '150px 88px 170px'}>
      <Reveal at={2} distance={18} style={{flexShrink: 0}}>
        <Kicker color={C.blue}>{p.hookKicker}</Kicker>
      </Reveal>

      {poster ? (
        <PosterCard
          src={p.posterUrl as string}
          ratio={p.posterRatio}
          caption={p.posterCaption}
          dur={dur}
        />
      ) : null}

      <Reveal at={6} distance={26} style={{marginTop: poster ? 26 : 34, flexShrink: 0}}>
        <div
          style={{
            fontSize: poster ? 76 : 88,
            fontWeight: 800,
            color: C.ink,
            lineHeight: 1.26,
            letterSpacing: poster ? -2.1 : -2.6,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
          }}
        >
          {p.hookTop}
        </div>
      </Reveal>

      <div
        style={{
          marginTop: poster ? 12 : 18,
          display: 'flex',
          alignItems: 'baseline',
          gap: 12,
          flexShrink: 0,
          opacity: clamp01(pop * 1.6),
          transform: `translateY(${(1 - pop) * 22}px) scale(${0.97 + pop * 0.03})`,
          transformOrigin: 'left bottom',
        }}
      >
        <div
          style={{
            fontSize: poster ? 232 : 300,
            fontWeight: 900,
            color: C.coral,
            lineHeight: 0.92,
            letterSpacing: poster ? -9 : -12,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {p.hookBigNumber}
        </div>
        <div
          style={{
            fontSize: poster ? 72 : 84,
            fontWeight: 800,
            color: C.ink,
            lineHeight: 1,
            letterSpacing: poster ? -1.8 : -2,
          }}
        >
          {p.hookUnit}
        </div>
      </div>

      <Reveal
        at={numberAt + 14}
        distance={16}
        style={{marginTop: poster ? 20 : 26, flexShrink: 0}}
      >
        <div
          style={{
            fontSize: poster ? 36 : 40,
            fontWeight: 600,
            color: C.inkMuted,
            letterSpacing: -0.6,
          }}
        >
          {p.hookLabel}
        </div>
      </Reveal>

      <Reveal at={subAt} distance={26} style={{marginTop: poster ? 40 : 64, flexShrink: 0}}>
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderLeft: `8px solid ${C.blue}`,
            borderRadius: 24,
            padding: poster ? '30px 34px' : '40px 44px',
            boxShadow: '0 18px 46px rgba(15, 23, 42, 0.07)',
            fontSize: poster ? 42 : 48,
            fontWeight: 600,
            color: C.ink,
            lineHeight: 1.5,
            letterSpacing: -1,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
          }}
        >
          {p.hookSub}
        </div>
      </Reveal>
    </SceneShell>
  );
};
