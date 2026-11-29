import type {BlogShortProps} from '../props';

/** 나레이션 문장에서 이 구절이 시작되는 프레임을 돌려주는 함수 */
export type BeatFn = (phrase: string, fallbackRatio?: number) => number;

export type SceneProps = {
  p: BlogShortProps;
  dur: number;
  at: BeatFn;
};
