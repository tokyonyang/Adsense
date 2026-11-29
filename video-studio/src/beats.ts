import type {BeatFn} from './scenes/types';

/**
 * 화면 요소가 나레이션 어느 지점에서 등장할지 정하는 계산.
 * 장면 컴포넌트와 효과음 배치(BlogShorts)가 같은 값을 쓰도록 여기에 모아둔다.
 */

export const hookNumberAt = (dur: number, at: BeatFn) =>
  Math.max(30, Math.min(at('667', 0.34) - 10, dur - 210));

export const hookSubAt = (dur: number, at: BeatFn) =>
  Math.max(hookNumberAt(dur, at) + 26, Math.min(at('IRP', 0.56) - 8, dur - 120));

export const compareCardAt = (index: number, dur: number, at: BeatFn) => {
  const fallbacks = [0.26, 0.6, 0.79];
  const phrases = ['일시금', '467', '334'];
  const tail = [250, 170, 150][index];
  const raw = Math.min(at(phrases[index], fallbacks[index]) - 8, dur - tail);
  return Math.max(30 + index * 44, raw);
};

export const compareFootnoteAt = (dur: number, at: BeatFn) =>
  Math.min(compareCardAt(2, dur, at) + 14, dur - 96);

export const takeawaySubAt = (dur: number, at: BeatFn) =>
  Math.max(40, Math.min(at('다만', 0.3) - 8, dur - 210));

export const takeawayCtaAt = (dur: number, at: BeatFn) =>
  Math.max(takeawaySubAt(dur, at) + 40, Math.min(at('전체', 0.74) - 8, dur - 110));
