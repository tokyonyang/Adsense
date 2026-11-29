import type {BlogShortProps} from './props';

/**
 * 장면 길이는 나레이션 음성 길이에서 나온다 (scripts/prepare_audio.py 와 같은 식).
 * 음성 초 → 프레임으로 올림한 뒤, 장면 앞뒤로 읽을 여백을 붙인다.
 */
export const FPS = 30;
export const LEAD_FRAMES = 12; // 장면 등장 후 음성 시작까지
export const TAIL_FRAMES = 20; // 음성 끝난 뒤 머무는 시간
export const MIN_SCENE_FRAMES = 84;
export const OVERLAP_FRAMES = 0; // 장면 사이는 겹치지 않고 배경으로 한 번 빠졌다 들어온다(겹치면 글자가 겹쳐 보임)
export const OUTRO_FRAMES = 24;
export const DEFAULT_SCENE_SECONDS = 7;

export type SceneTiming = {
  key: 'hook' | 'compare' | 'takeaway';
  start: number;
  frames: number;
  /** 이 장면 안에서 음성이 시작되는 프레임(0 기준) */
  voiceStart: number;
  voiceFrames: number;
};

export type Timeline = {
  scenes: SceneTiming[];
  total: number;
};

const KEYS: SceneTiming['key'][] = ['hook', 'compare', 'takeaway'];

export const buildTimeline = (p: BlogShortProps): Timeline => {
  const seconds = KEYS.map((_, i) => {
    const value = p.audio?.voice?.[i]?.seconds;
    return typeof value === 'number' && value > 0 ? value : DEFAULT_SCENE_SECONDS;
  });

  const frames = seconds.map((sec) =>
    Math.max(MIN_SCENE_FRAMES, LEAD_FRAMES + Math.ceil(sec * FPS) + TAIL_FRAMES),
  );

  const scenes: SceneTiming[] = [];
  let start = 0;
  KEYS.forEach((key, i) => {
    scenes.push({
      key,
      start,
      frames: frames[i],
      voiceStart: LEAD_FRAMES,
      voiceFrames: Math.ceil(seconds[i] * FPS),
    });
    start += frames[i] - OVERLAP_FRAMES;
  });

  const total = scenes[scenes.length - 1].start + scenes[scenes.length - 1].frames + OUTRO_FRAMES;
  return {scenes, total};
};
