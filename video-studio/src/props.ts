import type {Tone} from './theme';

/**
 * 쇼츠 한 편에 들어가는 데이터. 블로그 글 하나를 요약해서 만든 JSON을 그대로 넣으면 된다.
 * props/sample.json 과 같은 구조이며, 렌더링은 `--props=props/xxx.json` 으로 이 값을 덮어쓴다.
 */

export type CompareCard = {
  /** 카드 제목 (예: "일시금 · 바로 수령") */
  label: string;
  /** 제목 아래 작은 설명 */
  note: string;
  /** 큰 금액 숫자 (예: "667") */
  amount: string;
  /** 금액 단위 (예: "만 원") */
  unit: string;
  /** 막대 길이 0~1 */
  ratio: number;
  /** 카드 색 (기본: coral → blue → emerald 순환) */
  tone?: Tone;
  /** 강조 카드 여부 */
  highlight?: boolean;
};

export type VoiceClip = {
  /** public/ 기준 경로 (예: "audio/voice-1.mp3") */
  src: string;
  /** ffprobe 로 잰 실제 길이(초). scripts/prepare_audio.py 가 채운다. */
  seconds: number;
};

export type AudioTrack = {src: string; volume: number};

export type AudioProps = {
  /** 훅 / 비교 / 정리 순서 */
  voice: VoiceClip[];
  bgm?: AudioTrack;
  sfx?: {
    transition?: AudioTrack;
    pop?: AudioTrack;
    chime?: AudioTrack;
  };
};

export type NarrationProps = {
  voice: string;
  rate: string;
  hook: string;
  compare: string;
  takeaway: string;
};

export type BlogShortProps = {
  brand: string;
  category: string;
  hookKicker: string;
  hookTop: string;
  hookBigNumber: string;
  hookUnit: string;
  hookLabel: string;
  hookSub: string;
  compareKicker: string;
  compareTitle: string;
  cards: CompareCard[];
  compareFootnote: string;
  takeawayKicker: string;
  takeawayTitle: string;
  /** takeawayTitle 안에서 형광펜처럼 강조할 문구 */
  takeawayHighlight?: string;
  takeawaySub: string;
  ctaLabel: string;
  url: string;
  source: string;
  accent: string;
  /**
   * 공식 포스터/스틸 이미지 (선택).
   * - `https://...` 원격 URL, 또는 public/ 기준 경로(`poster.jpg`) 둘 다 된다.
   * - 값이 없으면 예전과 **완전히 같은** 화면이 나온다(카드 없음, 배경도 그대로).
   * - 원격 URL 은 `scripts/prepare_audio.py` 가 렌더 전에 `public/poster.<ext>` 로
   *   내려받아 두기 때문에 CI 에서 네트워크가 흔들려도 결과가 같다.
   */
  posterUrl?: string;
  /** 포스터 카드 아래에 얹는 짧은 출처 캡션 (예: "넷플릭스 공식 스틸"). 없으면 캡션 없음 */
  posterCaption?: string;
  /** 포스터 카드 가로÷세로 비율. 비우면 prepare_audio.py 가 이미지에서 재서 채운다(기본 0.7 = 세로 포스터) */
  posterRatio?: number;
  narration?: NarrationProps;
  audio?: AudioProps;
};

export const defaultProps: BlogShortProps = {
  brand: '디깅스팟',
  category: '퇴직연금',
  hookKicker: '2026 퇴직연금',
  hookTop: '퇴직금 1억 원,\n일시금으로 받으면',
  hookBigNumber: '667',
  hookUnit: '만 원',
  hookLabel: '퇴직소득세 + 지방소득세',
  hookSub: '“IRP에 넣으면 30% 감면”이라는 말,\n절반만 맞습니다.',
  compareKicker: '받는 방식별 세금',
  compareTitle: '같은 1억,\n세금은 이렇게 갈립니다',
  cards: [
    {
      label: '일시금 · 바로 수령',
      note: '실효세율 6.7% · 바로 내 통장',
      amount: '667',
      unit: '만 원',
      ratio: 1,
      tone: 'coral',
    },
    {
      label: '연금 1~10년차',
      note: '퇴직소득세 30% 감면',
      amount: '467',
      unit: '만 원',
      ratio: 0.7,
      tone: 'blue',
    },
    {
      label: '연금 21년차 이후',
      note: '퇴직소득세 50% 감면 · 76세부터',
      amount: '334',
      unit: '만 원',
      ratio: 0.5,
      tone: 'emerald',
      highlight: true,
    },
  ],
  compareFootnote:
    '21년차 감면까지 가려면 연금수령한도의 50%씩, 한 달 50만 원으로 20년 넘게 받아야 합니다.',
  takeawayKicker: '정리',
  takeawayTitle: '세금만 보면\n오래 받는 게 유리합니다',
  takeawayHighlight: '오래 받는 게',
  takeawaySub:
    '다만 21년차까지 계좌를 남기려면 한 달 50만 원.\n65세 국민연금까지의 5년을 무엇으로 메울지가 먼저입니다.',
  ctaLabel: '전체 계산표 · 표 6개',
  url: 'diggingspot.blogspot.com',
  source: '계산 기준 2026년 11월 · 소득세법 시행령 제40조의2·제40조의3',
  accent: '#2563EB',
  // posterUrl / posterCaption / posterRatio 는 선택 — 기본값에서는 넣지 않는다(기존 화면 유지).
  narration: {
    voice: 'ko-KR-SunHiNeural',
    rate: '+10%',
    hook: '퇴직금 1억 원을 일시금으로 받으면 세금은 667만 원. IRP에 넣으면 30% 감면이라는 말, 절반만 맞습니다.',
    compare:
      '같은 1억, 받는 방식에 따라 세금이 갈립니다. 일시금 667만 원. 연금으로 10년 안에 나눠 받으면 467만 원. 21년차 이후까지 받으면 334만 원까지 줄어듭니다.',
    takeaway:
      '세금만 보면 오래 받는 게 유리합니다. 다만 21년차 감면까지는 한 달 50만 원씩 20년이 넘게 필요합니다. 전체 계산표는 디깅스팟에서 확인하세요.',
  },
  audio: {
    voice: [
      {src: 'audio/voice-1.mp3', seconds: 8.832},
      {src: 'audio/voice-2.mp3', seconds: 13.632},
      {src: 'audio/voice-3.mp3', seconds: 12.264},
    ],
    bgm: {src: 'audio/bgm.wav', volume: 0.2},
    sfx: {
      transition: {src: 'audio/sfx-whoosh.wav', volume: 0.3},
      pop: {src: 'audio/sfx-pop.wav', volume: 0.22},
      chime: {src: 'audio/sfx-chime.wav', volume: 0.26},
    },
  },
};
