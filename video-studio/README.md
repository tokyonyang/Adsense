# video-studio — 블로그 글 → 세로 쇼츠 MP4

블로그 글 하나를 **JSON 한 개**로 요약해 넘기면, **1080×1920 세로 쇼츠 MP4(15초, 30fps, 450프레임)** 를 GitHub Actions에서 렌더합니다.
Remotion 기반이라 외부 스톡 영상·Pexels API 키가 필요 없습니다.

- 편집: `src/BlogShorts.tsx` (장면 3개 — Hook / 비교 / 정리)
- 데이터: `props/sample.json` (디깅스팟 「퇴직연금 일시금 vs 연금수령 2026」 실측 수치)
- 워크플로: `.github/workflows/render-video.yml` (이 디렉터리를 `working-directory` 로 사용)

## 렌더 실행

```bash
# 기본 샘플로 렌더
gh workflow run render-video.yml -R tokyonyang/Adsense

# 다른 글 props로 렌더 (경로는 video-studio/ 기준)
gh workflow run render-video.yml -R tokyonyang/Adsense \
  -f props_file=props/national-pension.json

# 결과 확인 (아티팩트: video.mp4 + frame-*.png)
gh run list -R tokyonyang/Adsense --workflow=render-video.yml --limit 5
gh run watch <run-id> -R tokyonyang/Adsense
gh run download <run-id> -R tokyonyang/Adsense -n blog-short-render -D ./out
```

## props 구조

| 필드 | 설명 |
| --- | --- |
| `brand`, `category` | 상단 브랜드명 / 주제 배지 |
| `hookTop`, `hookBigNumber`, `hookUnit`, `hookLabel`, `hookSub` | 1장면(훅). 큰 숫자 + 반전 문장 |
| `compareKicker`, `compareTitle`, `cards[]`, `compareFootnote` | 2장면(비교). 카드별 `label`·`note`·`amount`·`unit`·`ratio`(막대 0~1)·`highlight` |
| `takeawayKicker`, `takeawayTitle`, `takeawaySub` | 3장면(정리). `\n`으로 줄바꿈 |
| `url`, `source`, `accent` | 블로그 주소 / 계산 기준 각주 / 강조 색(기본 `#7CF2C0`) |

`--props=props.resolved.json`이 `defaultProps`를 통째로 덮어쓰므로, JSON에는 모든 필드를 넣습니다.

## 한글 폰트

Ubuntu 러너에는 한글 폰트가 없어 워크플로에서 `fonts-noto-cjk`를 설치하고, CSS는
`"Noto Sans CJK KR" → "Noto Sans KR" → "Apple SD Gothic Neo" → "Malgun Gothic"` 순으로 씁니다.
렌더 후 `frame-*.png`를 아티팩트로 남겨 두부(tofu, □□) 여부를 눈으로 확인할 수 있습니다.

## 로컬 개발

```bash
cd video-studio
npm install
npm run dev        # Remotion Studio
npm run render     # out/video.mp4
npm run typecheck
```
