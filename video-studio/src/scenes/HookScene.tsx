import React from 'react';
import {spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {C} from '../theme';
import {Kicker, Reveal, SceneShell, clamp01, ease} from '../ui';
import {hookNumberAt, hookSubAt} from '../beats';
import type {SceneProps} from './types';

export const HookScene: React.FC<SceneProps> = ({p, dur, at}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const numberAt = hookNumberAt(dur, at);
  const subAt = hookSubAt(dur, at);

  const pop = spring({
    frame: frame - numberAt,
    fps,
    config: {damping: 200, stiffness: 90, mass: 1},
  });

  return (
    <SceneShell dur={dur} padding="150px 88px 170px">
      <Reveal at={2} distance={18}>
        <Kicker color={C.blue}>{p.hookKicker}</Kicker>
      </Reveal>

      <Reveal at={6} distance={26} style={{marginTop: 34}}>
        <div
          style={{
            fontSize: 88,
            fontWeight: 800,
            color: C.ink,
            lineHeight: 1.26,
            letterSpacing: -2.6,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
          }}
        >
          {p.hookTop}
        </div>
      </Reveal>

      <div
        style={{
          marginTop: 18,
          display: 'flex',
          alignItems: 'baseline',
          gap: 12,
          opacity: clamp01(pop * 1.6),
          transform: `translateY(${(1 - pop) * 22}px) scale(${0.97 + pop * 0.03})`,
          transformOrigin: 'left bottom',
        }}
      >
        <div
          style={{
            fontSize: 300,
            fontWeight: 900,
            color: C.coral,
            lineHeight: 0.92,
            letterSpacing: -12,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {p.hookBigNumber}
        </div>
        <div
          style={{
            fontSize: 84,
            fontWeight: 800,
            color: C.ink,
            lineHeight: 1,
            letterSpacing: -2,
          }}
        >
          {p.hookUnit}
        </div>
      </div>

      <Reveal at={numberAt + 14} distance={16} style={{marginTop: 26}}>
        <div style={{fontSize: 40, fontWeight: 600, color: C.inkMuted, letterSpacing: -0.6}}>
          {p.hookLabel}
        </div>
      </Reveal>

      <Reveal at={subAt} distance={26} style={{marginTop: 64}}>
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.line}`,
            borderLeft: `8px solid ${C.blue}`,
            borderRadius: 24,
            padding: '40px 44px',
            boxShadow: '0 18px 46px rgba(15, 23, 42, 0.07)',
            fontSize: 48,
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
