import React from 'react';
import {spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, HERO} from '../theme';
import {Kicker, Reveal, SceneShell, clamp01, ease} from '../ui';
import {hookNumberAt, hookSubAt} from '../beats';
import {
  PosterHero,
  hasPoster,
  heroHeadlineSize,
  heroNumberSize,
} from '../poster';
import type {SceneProps} from './types';

/** 포스터가 없을 때의 훅 — v2 라이트 테마 그대로(포스터 기능 이전과 1프레임도 다르지 않다). */
const PlainHookScene: React.FC<SceneProps> = ({p, dur, at}) => {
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
      <Reveal at={2} distance={18} style={{flexShrink: 0}}>
        <Kicker color={C.blue}>{p.hookKicker}</Kicker>
      </Reveal>

      <Reveal at={6} distance={26} style={{marginTop: 34, flexShrink: 0}}>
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
          flexShrink: 0,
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

      <Reveal at={numberAt + 14} distance={16} style={{marginTop: 26, flexShrink: 0}}>
        <div
          style={{
            fontSize: 40,
            fontWeight: 600,
            color: C.inkMuted,
            letterSpacing: -0.6,
          }}
        >
          {p.hookLabel}
        </div>
      </Reveal>

      <Reveal at={subAt} distance={26} style={{marginTop: 64, flexShrink: 0}}>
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

const SHADOW = '0 2px 20px rgba(0, 0, 0, 0.55), 0 1px 3px rgba(0, 0, 0, 0.7)';
const SHADOW_STRONG = '0 4px 30px rgba(0, 0, 0, 0.6), 0 2px 6px rgba(0, 0, 0, 0.75)';

/**
 * 포스터가 있을 때의 훅 — 0프레임부터 사진이 화면을 가득 채우고, 아래쪽 스크림 위에
 * 헤드라인·큰 숫자가 바로 보인다. 사진 위에 글자를 얹는 대신 아래쪽을 진하게 덮어
 * 대비를 지키고, 사진이 어디까지 보이는지는 스크림이 정한다.
 */
const PosterHookScene: React.FC<SceneProps> = ({p, dur, at}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const numberAt = hookNumberAt(dur, at);
  const subAt = hookSubAt(dur, at);

  // 숫자는 0프레임부터 보이고, 나레이션이 숫자를 말할 때 아주 살짝만 튄다(톡 소리와 맞춤).
  const bump = spring({
    frame: frame - numberAt,
    fps,
    config: {damping: 200, stiffness: 90, mass: 1},
  });

  const subP = ease(frame, subAt, subAt + 14);
  const hSize = heroHeadlineSize(p.hookTop ?? '');
  const nSize = heroNumberSize(p.hookBigNumber ?? '');

  return (
    <SceneShell
      dur={dur}
      fadeIn={false}
      bleed={
        <PosterHero src={p.posterUrl as string} ratio={p.posterRatio} dur={dur} />
      }
    >
      <div
        style={{
          position: 'absolute',
          left: 88,
          right: 88,
          bottom: 174,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
          <div
            style={{
              width: 44,
              height: 8,
              borderRadius: 4,
              background: HERO.accentBar,
              boxShadow: '0 0 18px rgba(59, 130, 246, 0.55)',
            }}
          />
          <div
            style={{
              fontSize: 32,
              fontWeight: 800,
              color: HERO.inkSoft,
              letterSpacing: 1.1,
              lineHeight: 1,
              textShadow: SHADOW,
            }}
          >
            {p.hookKicker}
          </div>
        </div>

        <div
          style={{
            marginTop: 26,
            fontSize: hSize,
            fontWeight: 900,
            color: HERO.ink,
            lineHeight: 1.2,
            letterSpacing: -2.4,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
            textShadow: SHADOW_STRONG,
          }}
        >
          {p.hookTop}
        </div>

        <div
          style={{
            marginTop: 26,
            display: 'flex',
            alignItems: 'baseline',
            gap: 14,
            transform: `scale(${1 + bump * 0.035})`,
            transformOrigin: 'left bottom',
          }}
        >
          <div
            style={{
              fontSize: nSize,
              fontWeight: 900,
              color: HERO.number,
              lineHeight: 0.9,
              letterSpacing: -6,
              fontVariantNumeric: 'tabular-nums',
              textShadow: SHADOW_STRONG,
            }}
          >
            {p.hookBigNumber}
          </div>
          {p.hookUnit ? (
            <div
              style={{
                fontSize: 74,
                fontWeight: 800,
                color: HERO.ink,
                lineHeight: 1,
                letterSpacing: -1.8,
                textShadow: SHADOW,
              }}
            >
              {p.hookUnit}
            </div>
          ) : null}
        </div>

        <div
          style={{
            marginTop: 18,
            fontSize: 38,
            fontWeight: 700,
            color: HERO.inkSoft,
            letterSpacing: -0.6,
            lineHeight: 1.35,
            maxWidth: 904,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
            textShadow: SHADOW,
          }}
        >
          {p.hookLabel}
        </div>

        {p.hookSub ? (
          <div
            style={{
              marginTop: 30,
              maxWidth: 904,
              opacity: subP,
              transform: `translateY(${(1 - subP) * 18}px)`,
              background: HERO.glass,
              border: `1px solid ${HERO.glassLine}`,
              borderLeft: `7px solid ${HERO.accentBar}`,
              borderRadius: 22,
              padding: '26px 30px',
              fontSize: 40,
              fontWeight: 600,
              color: HERO.ink,
              lineHeight: 1.46,
              letterSpacing: -0.9,
              whiteSpace: 'pre-line',
              wordBreak: 'keep-all',
              textShadow: SHADOW,
            }}
          >
            {p.hookSub}
          </div>
        ) : null}
      </div>

      {p.posterCaption ? (
        <div
          style={{
            position: 'absolute',
            left: 88,
            right: 88,
            bottom: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            fontSize: 23,
            fontWeight: 600,
            color: HERO.inkMuted,
            letterSpacing: -0.1,
            textShadow: '0 1px 8px rgba(0, 0, 0, 0.6)',
          }}
        >
          <div
            style={{
              flex: 'none',
              width: 7,
              height: 7,
              borderRadius: 4,
              background: HERO.accentBar,
            }}
          />
          <div style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
            {p.posterCaption}
          </div>
        </div>
      ) : null}
    </SceneShell>
  );
};

export const HookScene: React.FC<SceneProps> = (props) =>
  hasPoster(props.p) ? <PosterHookScene {...props} /> : <PlainHookScene {...props} />;
