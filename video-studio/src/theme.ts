/** v2 라이트 테마 — 밝은 배경 + 진한 타이포 + 절제된 포인트 색. */

export const C = {
  bg: '#F7F9FC',
  bgTop: '#FBFCFE',
  surface: '#FFFFFF',
  ink: '#0B1220',
  inkSoft: '#43506B',
  inkMuted: '#8A97AB',
  line: '#E3E8F0',
  track: '#EDF1F7',
  blue: '#2563EB',
  blueSoft: '#E7EFFF',
  emerald: '#059669',
  emeraldSoft: '#E3F7EF',
  coral: '#F43F5E',
  coralSoft: '#FFEBEF',
} as const;

export type Tone = 'coral' | 'blue' | 'emerald';

export const TONES: Record<Tone, {solid: string; soft: string}> = {
  coral: {solid: C.coral, soft: C.coralSoft},
  blue: {solid: C.blue, soft: C.blueSoft},
  emerald: {solid: C.emerald, soft: C.emeraldSoft},
};

export const toneOf = (tone?: Tone): {solid: string; soft: string} =>
  TONES[tone ?? 'blue'];

/** Pretendard 를 우선 쓰고, 실패하면 시스템 한글 폰트로 떨어진다. */
export const FONT_STACK =
  '"Pretendard", "Pretendard Variable", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
