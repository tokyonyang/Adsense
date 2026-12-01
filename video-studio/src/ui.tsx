import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';
import {C, FONT_STACK, HERO} from './theme';

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 프레임 구간을 0→1 로 부드럽게. 등장 모션은 전부 이 함수 하나로 통일한다. */
export const ease = (frame: number, from: number, to: number) =>
  interpolate(frame, [from, to], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

/** 아래에서 살짝 올라오며 나타난다 — 거리/시간을 짧게 잡아 산만하지 않게. */
export const Reveal: React.FC<{
  at?: number;
  duration?: number;
  distance?: number;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({at = 0, duration = 15, distance = 24, style, children}) => {
  const frame = useCurrentFrame();
  const p = ease(frame, at, at + duration);
  return (
    <div
      style={{
        opacity: p,
        transform: `translateY(${(1 - p) * distance}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/**
 * 장면 공통 프레임 — 안전 여백 + 등장/퇴장 페이드.
 *
 * bleed: 장면 전체를 덮는 배경 레이어(포스터 히어로). 패딩·세로 정렬의 영향을 받지 않는다.
 * fadeIn: false 면 0프레임부터 바로 보인다(첫 프레임이 빈 화면이면 안 되는 장면용). 퇴장 페이드는 그대로.
 */
export const SceneShell: React.FC<{
  dur: number;
  padding?: string;
  children: React.ReactNode;
  justify?: React.CSSProperties['justifyContent'];
  bleed?: React.ReactNode;
  fadeIn?: boolean;
}> = ({dur, padding = '150px 88px 200px', children, justify = 'center', bleed, fadeIn = true}) => {
  const frame = useCurrentFrame();
  const enter = fadeIn ? ease(frame, 0, 10) : 1;
  const exit = 1 - ease(frame, dur - 10, dur - 1);
  return (
    <AbsoluteFill style={{fontFamily: FONT_STACK, opacity: Math.min(enter, exit)}}>
      {bleed}
      <AbsoluteFill
        style={{
          padding,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: justify,
        }}
      >
        {children}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** 작은 라벨 — 색 막대 + 대문자 느낌의 짧은 문구. */
export const Kicker: React.FC<{color?: string; children: React.ReactNode}> = ({
  color = C.blue,
  children,
}) => (
  <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
    <div style={{width: 34, height: 8, borderRadius: 4, background: color}} />
    <div
      style={{
        fontSize: 31,
        fontWeight: 700,
        color,
        letterSpacing: 1.2,
        lineHeight: 1,
      }}
    >
      {children}
    </div>
  </div>
);

export const Pill: React.FC<{
  color: string;
  background: string;
  border?: string;
  children: React.ReactNode;
}> = ({color, background, border, children}) => (
  <div
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      height: 52,
      padding: '0 22px',
      borderRadius: 999,
      background,
      border: border ? `1.5px solid ${border}` : undefined,
      color,
      fontSize: 26,
      fontWeight: 700,
      letterSpacing: 0.6,
    }}
  >
    {children}
  </div>
);

/** 브랜드 마크 — 작은 막대 그래프 아이콘. onDark: 포스터 히어로 위(어두운 배경)용. */
export const BrandMark: React.FC<{size?: number; onDark?: boolean}> = ({size = 46, onDark}) => (
  <svg width={size} height={size} viewBox="0 0 46 46" style={{display: 'block'}}>
    <rect width="46" height="46" rx="14" fill={onDark ? 'rgba(255, 255, 255, 0.16)' : C.ink} />
    {onDark ? (
      <rect x="0.75" y="0.75" width="44.5" height="44.5" rx="13.5" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
    ) : null}
    <rect x="11" y="27" width="6" height="8" rx="2" fill="#FFFFFF" opacity="0.75" />
    <rect x="20" y="21" width="6" height="14" rx="2" fill="#FFFFFF" opacity="0.9" />
    <rect x="29" y="14" width="6" height="21" rx="2" fill={onDark ? HERO.accent : C.blue} />
  </svg>
);

/** 각주용 ! 아이콘 */
export const AlertIcon: React.FC<{color?: string; size?: number}> = ({
  color = C.blue,
  size = 34,
}) => (
  <svg width={size} height={size} viewBox="0 0 34 34" style={{flex: 'none', marginTop: 8}}>
    <circle cx="17" cy="17" r="16" fill={`${color}14`} />
    <circle cx="17" cy="17" r="16" stroke={`${color}55`} strokeWidth="1.5" fill="none" />
    <rect x="15.4" y="8.5" width="3.2" height="11" rx="1.6" fill={color} />
    <circle cx="17" cy="24" r="2" fill={color} />
  </svg>
);

export const ArrowIcon: React.FC<{color?: string; size?: number}> = ({
  color = C.blue,
  size = 28,
}) => (
  <svg width={size} height={size} viewBox="0 0 28 28" style={{display: 'block'}}>
    <path
      d="M5 14h16M14 7l7 7-7 7"
      stroke={color}
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </svg>
);
