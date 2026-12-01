import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import type {BlogShortProps} from './props';
import {HERO} from './theme';
import {ease} from './ui';

/**
 * 공식 포스터/스틸 한 장을 1장면(훅)의 **히어로 배경**으로 쓰는 부품들.
 *
 * 원칙
 *  - posterUrl 이 없으면 아무것도 그리지 않는다 → 기존 렌더 결과가 1프레임도 바뀌지 않는다.
 *  - 0프레임에 바로 보인다(빈 화면/흰 화면에서 페이드인하지 않는다). 피드 첫 프레임·썸네일이 목적이다.
 *  - 사진은 화면을 가득 채우고, 글자는 아래쪽에만 얹는다. 그 자리는 진한 스크림으로 덮어
 *    어떤 사진 위에서도 흰 글씨 대비가 유지된다.
 *  - 2·3장면(비교/정리)은 라이트 테마 그대로 — 히어로는 1장면에서만 쓰인다.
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
 * 히어로(1장면)가 빠져나가는 구간의 불투명도.
 * TopBar·블로그 주소 줄이 이 값으로 교차 페이드해서, 장면 경계에서 색이 튀지 않는다.
 */
export const heroOpacity = (frame: number, dur: number): number => 1 - ease(frame, dur - 10, dur - 1);

/** 히어로 글자 폭 — 좌우 88px 안전 여백을 뺀 904px */
export const HERO_TEXT_WIDTH = 904;

/** 한 줄 폭을 글자 종류별로 어림한다 — 한글 1.0em, 라틴/숫자 0.56em, 공백 0.3em. */
const emWidth = (line: string): number => {
  let w = 0;
  for (const ch of line) {
    if (ch === ' ') w += 0.3;
    else if (/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(ch)) w += 1;
    else if (/[0-9]/.test(ch)) w += 0.56;
    else if (/[A-Za-z]/.test(ch)) w += 0.58;
    else w += 0.45;
  }
  return w;
};

/**
 * 헤드라인 크기 — props 의 줄바꿈(\n)을 그대로 두고, 가장 긴 줄이 904px 을 넘지 않는
 * 가장 큰 크기를 고른다. 글이 길어도 3줄을 넘겨 화면을 밀어내지 않게 한다.
 */
export const heroHeadlineSize = (text: string, width = HERO_TEXT_WIDTH): number => {
  const lines = (text ?? '').split('\n');
  const widest = Math.max(1, ...lines.map((l) => emWidth(l)));
  const ladder = lines.length >= 3 ? [88, 82, 76, 70, 64, 58] : [96, 90, 84, 78, 72, 66, 60];
  for (const size of ladder) {
    if (widest * size <= width) {
      return size;
    }
  }
  return ladder[ladder.length - 1];
};

/** 큰 숫자 크기 — 자릿수가 많을수록 줄인다("2,395" 같은 금액도 한 줄에 들어가게). */
export const heroNumberSize = (value: string): number => {
  const len = (value ?? '').replace(/\s/g, '').length;
  if (len <= 2) return 236;
  if (len === 3) return 214;
  if (len === 4) return 186;
  if (len === 5) return 158;
  return 132;
};

/**
 * 배경용 옅은 사진 — 2·3장면(라이트 테마)에서만 보이는 아주 옅은 틴트.
 * 1장면은 PosterHero 가 화면을 다 덮으므로 이 틴트는 보이지 않는다.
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
 * 스크림 — 위(브랜드 줄)와 아래(헤드라인) 두 곳만 진하게 덮고 가운데는 사진을 살린다.
 * 경계를 부드럽게 풀어 "사진 위에 판을 얹은" 느낌이 나지 않게 한다.
 */
const SCRIM =
  'linear-gradient(180deg,' +
  'rgba(7, 10, 16, 0.92) 0%,' +
  'rgba(7, 10, 16, 0.88) 3%,' +
  'rgba(7, 10, 16, 0.79) 7%,' +
  'rgba(7, 10, 16, 0.54) 11%,' +
  'rgba(7, 10, 16, 0.21) 16%,' +
  'rgba(7, 10, 16, 0.04) 22%,' +
  'rgba(7, 10, 16, 0) 30%,' +
  'rgba(7, 10, 16, 0.10) 40%,' +
  'rgba(7, 10, 16, 0.30) 46%,' +
  'rgba(7, 10, 16, 0.50) 52%,' +
  'rgba(7, 10, 16, 0.68) 58%,' +
  'rgba(7, 10, 16, 0.83) 66%,' +
  'rgba(7, 10, 16, 0.92) 76%,' +
  'rgba(7, 10, 16, 0.97) 88%,' +
  'rgba(7, 10, 16, 0.98) 100%)';

/**
 * 히어로 배경 — 화면 전체를 덮는 사진 한 장 + 스크림.
 *
 * - 세로 포스터/정사각(비율 ≤ 1.15): cover 로 화면을 꽉 채운다(좌우만 살짝 잘린다).
 * - 가로 스틸(비율 > 1.15): 화면을 꽉 채우면 인물이 잘리므로, 상단에 원본 비율 그대로
 *   폭 100% 밴드로 크게 놓고 나머지는 같은 사진을 크게 흐린 블리드로 메운다.
 * - 줌은 아주 느린 Ken Burns. 0프레임의 배율이 이미 1보다 커서 가장자리가 비지 않는다.
 */
export const PosterHero: React.FC<{src: string; ratio?: number; dur: number}> = ({
  src,
  ratio,
  dur,
}) => {
  const frame = useCurrentFrame();
  const res = posterSrc(src);
  const r = safeRatio(ratio);
  const wide = r > 1.15;

  const zoom = interpolate(frame, [0, Math.max(1, dur)], [1.035, 1.11], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad),
  });

  // 가로 스틸 밴드 높이 — 화면 폭에 맞춘 원본 비율. 너무 낮으면 잘라서라도 크게 만든다.
  const bandHeight = Math.min(980, Math.max(720, Math.round(1080 / r)));

  return (
    <AbsoluteFill style={{backgroundColor: HERO.base, overflow: 'hidden'}}>
      {wide ? (
        <Img
          src={res}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'blur(64px) brightness(0.42) saturate(1.05)',
            transform: 'scale(1.35)',
          }}
        />
      ) : null}

      {wide ? (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: 1080,
            height: bandHeight,
            overflow: 'hidden',
          }}
        >
          <Img
            src={res}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${zoom})`,
              transformOrigin: '50% 50%',
            }}
          />
          {/* 밴드 아래 모서리를 배경으로 부드럽게 잇는다(사진이 딱 끊겨 보이지 않게). */}
          <AbsoluteFill
            style={{
              background:
                'linear-gradient(180deg, rgba(7, 10, 16, 0) 58%, rgba(7, 10, 16, 0.5) 82%, rgba(7, 10, 16, 0.9) 100%)',
            }}
          />
        </div>
      ) : (
        <Img
          src={res}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: `scale(${zoom})`,
            transformOrigin: '50% 45%',
          }}
        />
      )}

      <AbsoluteFill style={{background: SCRIM}} />
    </AbsoluteFill>
  );
};
