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
  /** 강조 카드 여부 */
  highlight?: boolean;
};

export type BlogShortProps = {
  brand: string;
  category: string;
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
  takeawaySub: string;
  url: string;
  source: string;
  accent: string;
};

export const defaultProps: BlogShortProps = {
  brand: '디깅스팟',
  category: '퇴직연금',
  hookTop: '퇴직금 1억 원, 일시금으로 받으면',
  hookBigNumber: '667',
  hookUnit: '만 원',
  hookLabel: '퇴직소득세 + 지방소득세',
  hookSub: '"IRP에 넣으면 30% 감면"이라는 말,\n절반만 맞습니다.',
  compareKicker: '받는 방식별 세금',
  compareTitle: '같은 1억, 세금은 이렇게 갈립니다',
  cards: [
    {
      label: '일시금 · 바로 수령',
      note: '실효세율 6.7% · 바로 내 통장',
      amount: '667',
      unit: '만 원',
      ratio: 1,
    },
    {
      label: '연금 1~10년차',
      note: '퇴직소득세 30% 감면',
      amount: '467',
      unit: '만 원',
      ratio: 0.7,
    },
    {
      label: '연금 21년차 이후',
      note: '퇴직소득세 50% 감면 · 76세부터',
      amount: '334',
      unit: '만 원',
      ratio: 0.5,
      highlight: true,
    },
  ],
  compareFootnote:
    '21년차 감면까지 가려면 연금수령한도의 50%씩, 한 달 50만 원으로 20년 넘게 받아야 합니다.',
  takeawayKicker: '정리',
  takeawayTitle: '세금만 보면\n오래 받는 게 유리합니다',
  takeawaySub:
    '다만 21년차까지 계좌를 남기려면 한 달 50만 원.\n65세 국민연금까지의 5년을 무엇으로 메울지가 먼저입니다.',
  url: 'diggingspot.blogspot.com',
  source: '계산 기준 2026년 11월 · 소득세법 시행령 제40조의2·제40조의3',
  accent: '#7CF2C0',
};
