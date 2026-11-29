import {useEffect, useState} from 'react';
import {continueRender, delayRender, staticFile} from 'remotion';

/**
 * Pretendard 를 public/fonts 에서 불러온다.
 * 로컬(macOS)과 GitHub Actions(Ubuntu) 어디서 렌더해도 같은 글꼴/같은 자간이 나오도록
 * 시스템 폰트에 기대지 않고 woff2 를 저장소에 함께 둔다.
 */
const FILES: Record<number, string> = {
  500: 'Pretendard-Medium.woff2',
  600: 'Pretendard-SemiBold.woff2',
  700: 'Pretendard-Bold.woff2',
  800: 'Pretendard-ExtraBold.woff2',
  900: 'Pretendard-Black.woff2',
};

const WEIGHTS = Object.keys(FILES).map(Number);
const SAMPLE = '퇴직금 667만 원 세금 연금수령';

let injected = false;

const injectFaces = () => {
  if (injected || typeof document === 'undefined') {
    return;
  }
  const css = WEIGHTS.map(
    (weight) =>
      `@font-face{font-family:"Pretendard";font-weight:${weight};font-style:normal;` +
      `font-display:block;src:url("${staticFile(`fonts/${FILES[weight]}`)}") format("woff2");}`,
  ).join('\n');
  const style = document.createElement('style');
  style.setAttribute('data-pretendard', 'v2');
  style.textContent = css;
  document.head.appendChild(style);
  injected = true;
};

export const usePretendard = () => {
  const [handle] = useState(() => delayRender('Pretendard 폰트 로드'));

  useEffect(() => {
    injectFaces();
    Promise.all(WEIGHTS.map((weight) => document.fonts.load(`${weight} 80px "Pretendard"`, SAMPLE)))
      .then(() => document.fonts.ready)
      .then(() => continueRender(handle))
      .catch((error) => {
        // 폰트를 못 받아도 렌더는 계속한다(폴백 폰트로 그려지고, 프리뷰 PNG 로 확인 가능).
        console.error('[fonts] Pretendard 로드 실패', error);
        continueRender(handle);
      });
  }, [handle]);
};
