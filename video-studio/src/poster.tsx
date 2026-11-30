import React from 'react';
import {AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import type {BlogShortProps} from './props';
import {C, FONT_STACK} from './theme';

/**
 * 공식 포스터/스틸 한 장을 "조용히" 얹는 부품들.
 *
 * 원칙
 *  - posterUrl 이 없으면 아무것도 그리지 않는다 → 기존 렌더 결과가 1프레임도 바뀌지 않는다.
 *  - 글자는 지금의 라이트 테마 그대로 둔다(어두운 배경 + 흰 글씨로 뒤집지 않는다).
 *    그래서 배경은 "사진을 아주 옅게 번지게 한 틴트"로만 쓰고, 흰색을 덮어 대비를 지킨다.
 *  - 포스터는 카드 한 장으로만 보여준다(테두리·라운드·그림자). 사진 위에 글자를 얹지 않는다.
 */

/** 이미지가 없을 때 쓰는 기본 비율(가로÷세로). 0.7 ≈ 세로 포스터 2:3 */
export const DEFAULT_POSTER_RATIO = 0.7;

/** posterUrl 이 실제로 있는지. 공백 문자열은 없는 것으로 본다. */
export const hasPoster = (p: BlogShortProps): boolean =>
  typeof p.posterUrl === 'string' && p.posterUrl.trim().length > 0;

/** 원격 URL 은 그대로, public/ 기준 경로는 staticFile 로 바꾼다. */
export const posterSrc = (url: string): string => {
  const u = url.trim();
  return /^(https?:)?\/\//i.test(u) ? u : staticFile(u);
};

const safeRatio = (ratio?: number): number =>
  typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0.25 && ratio < 4
    ? ratio
    : DEFAULT_POSTER_RATIO;

/**
 * 배경용 옅은 사진 — 크게 흐리고, 흰색을 덮어 글자 대비를 지킨다.
 * 장면 전체에 깔리므로 그 자체로는 움직이지 않는다(움직임은 카드에만).
 */
export const PosterWash: React.FC<{src: string}> = ({src}) => (
  <AbsoluteFill style={{overflow: 'hidden'}}>
    <Img
      src={posterSrc(src)}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        filter: 'blur(64px) saturate(1.15)',
        transform: 'scale(1.25)',
        opacity: 0.55,
      }}
    />
    <AbsoluteFill
      style={{
        background:
          'linear-gradient(180deg, rgba(251, 252, 254, 0.80) 0%, rgba(247, 249, 252, 0.88) 55%, rgba(247, 249, 252, 0.92) 100%)',
      }}
    />
  </AbsoluteFill>
);

/**
 * 포스터 카드 — 라운드 프레임 + 아주 느린 줌(Ken Burns) + 캡션 한 줄.
 * 남는 세로 공간을 flex 로 다 쓰고(글자 길이에 따라 자동으로 커지고 작아진다),
 * 사진은 잘리지 않도록 contain 으로 넣고 뒤에는 같은 사진을 흐리게 깔아 여백을 메운다.
 */
export const PosterCard: React.FC<{
  src: string;
  ratio?: number;
  caption?: string;
  dur: number;
}> = ({src, ratio, caption, dur}) => {
  const frame = useCurrentFrame();
  const res = posterSrc(src);
  const r = safeRatio(ratio);

  const enter = interpolate(frame, [0, 16], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const zoom = interpolate(frame, [0, Math.max(1, dur)], [1.015, 1.075], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // 가로 스틸은 폭 기준, 세로 포스터는 높이 기준으로 카드를 잡아야 빈 여백이 안 생긴다.
  const frameSize: React.CSSProperties =
    r > 1.05
      ? {width: '100%', aspectRatio: String(r), maxHeight: '100%'}
      : {height: '100%', aspectRatio: String(r), maxWidth: '100%'};

  return (
    <div
      style={{
        flex: '1 1 0px',
        minHeight: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 30,
        paddingBottom: 6,
        boxSizing: 'border-box',
        opacity: enter,
        transform: `translateY(${(1 - enter) * 18}px)`,
      }}
    >
      <div
        style={{
          ...frameSize,
          position: 'relative',
          boxSizing: 'border-box',
          borderRadius: 44,
          overflow: 'hidden',
          background: C.ink,
          border: '1px solid rgba(255, 255, 255, 0.6)',
          boxShadow: '0 34px 80px rgba(11, 18, 32, 0.20), 0 0 0 1px rgba(11, 18, 32, 0.05)',
        }}
      >
        {/* 여백 메우기 — 같은 사진을 크게 흐리게. 사진이 잘리지 않게 contain 과 짝을 이룬다. */}
        <Img
          src={res}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'blur(30px) saturate(1.1) brightness(0.85)',
            transform: 'scale(1.2)',
          }}
        />
        <Img
          src={res}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            transform: `scale(${zoom})`,
            transformOrigin: 'center',
          }}
        />
        {caption ? (
          <>
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: 200,
                background:
                  'linear-gradient(0deg, rgba(6, 10, 20, 0.72) 0%, rgba(6, 10, 20, 0.0) 100%)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: 32,
                right: 32,
                bottom: 30,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                fontFamily: FONT_STACK,
                fontSize: 23,
                fontWeight: 700,
                color: '#FFFFFF',
                letterSpacing: 0.2,
                textShadow: '0 2px 10px rgba(0, 0, 0, 0.35)',
              }}
            >
              <div
                style={{
                  flex: 'none',
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  background: C.blue,
                  boxShadow: '0 0 0 4px rgba(37, 99, 235, 0.25)',
                }}
              />
              <div style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                {caption}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
