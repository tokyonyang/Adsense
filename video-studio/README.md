# video-studio — 블로그 글 → 세로 쇼츠 MP4 (v2)

블로그 글 하나를 **JSON 한 개**로 요약해 넘기면, **1080×1920 세로 쇼츠 MP4**를 GitHub Actions 또는 로컬에서 렌더합니다.
v2 는 라이트 테마 + 굵은 타이포 + 한국어 AI 나레이션 + 배경 패드/효과음까지 들어간 "진짜 쇼츠" 버전입니다.

- 화면: `src/` (장면 3개 — 훅 / 비교 / 정리), 밝은 배경(`#F7F9FC`) + Pretendard 굵은 글씨 + 색 카드/막대
- 포스터: `posterUrl` 한 줄(선택) → 훅에 둥근 포스터/스틸 카드 (없으면 예전과 동일)
- 데이터: `props/sample.json` (디깅스팟 「퇴직연금 일시금 vs 연금수령 2026」 실측 수치)
- 음성·효과음: `public/audio/` (edge-tts 나레이션 + numpy 합성 패드/효과음)
- 폰트: `public/fonts/Pretendard-*.woff2` (저장소에 동봉 → 로컬/CI 결과 동일)
- 워크플로: `.github/workflows/render-video.yml` (이 디렉터리를 `working-directory` 로 사용)

## 렌더 실행

```bash
# CI (워크플로가 main 에 올라간 뒤)
gh workflow run render-video.yml -R tokyonyang/Adsense

# 다른 글 props로 렌더 (경로는 video-studio/ 기준)
gh workflow run render-video.yml -R tokyonyang/Adsense \
  -f props_file=props/national-pension.json

# 공식 포스터/스틸을 넣어서 렌더 (props 의 posterUrl 을 덮어쓴다)
gh workflow run render-video.yml -R tokyonyang/Adsense \
  -f props_file=props/sample.json \
  -f poster_url=https://example.com/poster.jpg

# 결과 확인 (아티팩트: video.mp4 + frame-*.png + ffprobe.json)
gh run list -R tokyonyang/Adsense --workflow=render-video.yml --limit 5
gh run download <run-id> -R tokyonyang/Adsense -n blog-short-render -D ./out
```

```bash
# 로컬
cd video-studio
npm install
npm run audio      # 나레이션 + 배경음 + 장면 길이 계산 (props/*.json 의 audio 갱신)
npm run render     # out/video.mp4
npm run dev        # Remotion Studio 미리보기
npm run typecheck
```

로컬 `npm run audio` 에는 `edge-tts` 와 `numpy` 가 필요합니다.

```bash
python3 -m pip install edge-tts numpy
```

## 오디오 파이프라인 (`scripts/prepare_audio.py`)

0. `props.posterUrl` 이 원격 URL 이면 `public/poster.<ext>` 로 내려받고 `posterRatio` 가 비어 있으면
   이미지 크기에서 채웁니다(위 「포스터(선택)」 참고). TTS 와 무관하게 항상 먼저 실행됩니다.
1. `props.narration` 의 문장 3개(훅 / 비교 / 정리)를 **edge-tts** 로 합성 → `public/audio/voice-1~3.mp3`
   - 기본 보이스 `ko-KR-SunHiNeural`, 속도 `+10%` (props 에서 바꿀 수 있음)
   - API 키 없이 동작하고, 네트워크/서비스 오류 시 **커밋된 mp3 를 그대로 사용**합니다(`--no-tts` 로 강제).
   - **문장이 바뀌면 자동으로 다시 만듭니다.** 보이스·속도·문장을 SHA-256 지문으로 만들어 `public/audio/voice-hashes.json` 에 남기고, 지금 props 의 지문과 다르면 `--force-tts` 없이도 재생성합니다. 지문이 같으면 `(kept)` 로 빠르게 지나갑니다 — 그래서 새 글 props 로 워크플로를 돌려도 이전 글의 음성이 섞이지 않습니다.
   - TTS 가 실패해 기존 mp3 로 폴백하면 로그와 Actions Step Summary(`⚠️` 줄)에 경고가 남고, 그 파일의 지문은 갱신하지 않아 다음 실행에서 같은 문장으로 다시 시도합니다. `--no-tts` 로 돌릴 때 지금 나레이션과 음성이 어긋나 있으면 역시 경고합니다.
2. 배경 패드 `bgm.wav`(16초 루프, Am9–Fmaj7–Cmaj7–G6)와 효과음 `sfx-whoosh / sfx-pop / sfx-chime` 을 numpy 로 합성합니다. 외부 음원·라이선스 없음.
3. ffprobe 로 실제 음성 길이를 재서 `props.audio.voice[].seconds` 를 채웁니다.
4. 장면 길이 = `앞 여백 12f + 음성 길이 + 뒤 여백 20f` (최소 84f) → 나레이션이 끝나면 다음 장면으로 넘어갑니다.

음량 기준(실측): 나레이션 RMS 약 **-17 dBFS**, 배경 패드는 그보다 **15 dB 아래**(volume 0.20)로 깔립니다.
효과음은 장면 전환(휘익), 큰 숫자 등장(톡), 마무리 CTA(벨) 3곳에만 씁니다.

## 화면/타이밍

- `src/timeline.ts` 가 props 의 음성 초에서 장면 시작·길이·총 프레임을 계산하고, `Root.tsx` 의 `calculateMetadata` 가 영상 길이를 그 값으로 맞춥니다. 음성이 길어지면 영상도 자동으로 길어집니다.
- `src/beats.ts` 가 "나레이션 몇 번째 글자에서 이 요소가 나온다"를 프레임으로 환산합니다. 그래서 큰 숫자·카드·CTA 는 말하는 순간에 나타납니다(효과음도 같은 함수를 씁니다).
- 장면 사이는 겹치지 않고 배경으로 한 번 빠졌다 들어옵니다(겹치면 글자가 겹쳐 보이기 때문).

## props 구조

| 필드 | 설명 |
| --- | --- |
| `brand`, `category` | 상단 브랜드명 / 주제 배지 |
| `hookKicker` | 1장면 위 작은 라벨(예: "2026 퇴직연금") |
| `hookTop`, `hookBigNumber`, `hookUnit`, `hookLabel`, `hookSub` | 1장면(훅). 큰 숫자 + 반전 문장. `\n` 으로 줄바꿈 |
| `compareKicker`, `compareTitle`, `cards[]`, `compareFootnote` | 2장면(비교). 카드별 `label`·`note`·`amount`·`unit`·`ratio`(막대 0~1)·`tone`(`coral`/`blue`/`emerald`)·`highlight` |
| `takeawayKicker`, `takeawayTitle`, `takeawayHighlight`, `takeawaySub` | 3장면(정리). `takeawayHighlight` 문구만 형광펜처럼 칠해집니다 |
| `ctaLabel`, `url`, `source` | 마무리 카드 라벨 / 블로그 주소 / 계산 기준 각주 |
| `accent` | 대표 강조색(기본 `#2563EB`) |
| `posterUrl` | **선택** 공식 포스터/스틸 이미지. `https://` 원격 URL 또는 `public/` 기준 경로 |
| `posterCaption` | **선택** 포스터 카드 아래 한 줄 캡션(예: `넷플릭스 공식 스틸`) |
| `posterRatio` | **선택** 카드 가로÷세로. 비우면 `prepare_audio.py` 가 이미지에서 재서 채운다 |
| `narration` | `{voice, rate, hook, compare, takeaway}` — TTS 문장과 보이스 설정 |
| `audio` | `{voice:[{src, seconds}], bgm:{src, volume}, sfx:{...}}` — `prepare_audio.py` 가 채웁니다 |

`--props=props.resolved.json` 이 `defaultProps`를 통째로 덮어쓰므로, JSON에는 모든 필드를 넣습니다.
`audio` 가 없는 JSON 도 렌더되지만(장면당 7초 가정, 무음) 나레이션이 없으니 `narration` 을 함께 넣고 `npm run audio` 를 돌리세요.

## 포스터(선택) — `posterUrl`

`posterUrl` 한 줄만 넣으면 훅(1장면) 위쪽에 **둥근 포스터 카드**가 들어갑니다.

```jsonc
{
  // ... 나머지 props 는 그대로 ...
  "posterUrl": "https://blogger.googleusercontent.com/.../bridgerton-s4-masquerade-still.jpg",
  "posterCaption": "넷플릭스 공식 스틸",
  "posterRatio": 1.5   // 생략 가능 — 생략하면 다운로드한 이미지 크기에서 자동 계산
}
```

```bash
gh workflow run render-video.yml -R tokyonyang/Adsense --ref main \
  -f props_json="$(cat props.json)" \
  -f poster_url=https://blogger.googleusercontent.com/.../still.jpg
```

- **렌더 전에 미리 받습니다.** `posterUrl` 이 `http(s)://` 면 `scripts/prepare_audio.py` 가 렌더 단계 전에
  `public/poster.<ext>` 로 내려받고 props 의 경로를 그 파일로 바꿉니다. 그래서 렌더 중 네트워크가 흔들리거나
  원본 서버가 핫링크를 막아도 결과가 같습니다. 받은 URL 은 `public/poster.url` 에 남겨 같은 URL 이면 다시 받지 않습니다.
  내려받기에 실패하면 경고를 남기고 원격 URL 그대로 렌더합니다(그 경우만 네트워크에 의존).
- **글자는 그대로 라이트 테마입니다.** 사진을 배경으로 쓰면서 흰 글씨로 뒤집지 않고, 사진은
  (1) 아주 크게 흐린 옅은 틴트로 배경에 한 겹, (2) 둥근 카드 한 장으로만 보여줍니다.
  사진 위에 글자를 얹지 않으므로 한글 대비가 떨어지지 않습니다.
- **카드 크기는 남는 공간을 자동으로 씁니다.** 카드가 `flex` 로 남는 세로 공간을 차지하고, 그만큼
  훅의 글자 크기·여백이 조금 줄어듭니다. 사진은 `contain`(잘리지 않음) + 같은 사진을 흐리게 깐 여백으로
  어떤 비율(세로 포스터 2:3, 가로 스틸 16:9)이든 깔끔하게 들어갑니다. 아주 느린 줌(Ken Burns)이 붙습니다.
- **`posterUrl` 이 없으면 예전과 1프레임도 다르지 않습니다.** 기존 `props_json` 페이로드는 그대로 동작합니다.
  포스터는 훅 장면에만 나오고, 비교/정리 장면 레이아웃은 손대지 않았습니다.
- 저장소에 포스터를 같이 넣고 싶으면 `public/posters/xxx.jpg` 처럼 다른 이름으로 두고
  `posterUrl` 에 그 경로를 쓰세요(`public/poster.*` 는 생성물이라 `.gitignore` 에 있습니다).

## 한글 폰트

`public/fonts/Pretendard-{Medium,SemiBold,Bold,ExtraBold,Black}.woff2` 를 `@font-face` 로 등록하고
`document.fonts.load()` 가 끝난 뒤 렌더를 시작합니다(`delayRender`). 시스템 폰트에 의존하지 않아
macOS 로컬과 Ubuntu 러너의 줄바꿈·자간이 같게 나옵니다. 폰트 로드에 실패해도 렌더는 계속되고,
`frame-*.png` 로 두부(□□) 여부를 확인할 수 있습니다.

## 검증

렌더 후 워크플로가 자동으로 확인합니다.

- 해상도 1080×1920, 30fps, h264 + **aac 오디오 스트림 존재**(없으면 실패)
- 길이/프레임 수/파일 크기 → `out/ffprobe.json` 및 Step Summary

로컬에서 같은 확인:

```bash
ffprobe -v error -show_entries stream=codec_name,codec_type,width,height,r_frame_rate \
  -of json out/video.mp4
```
