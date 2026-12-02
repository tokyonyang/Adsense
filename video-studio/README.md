# video-studio — 블로그 글 → 세로 쇼츠 MP4 (v2)

블로그 글 하나를 **JSON 한 개**로 요약해 넘기면, **1080×1920 세로 쇼츠 MP4**를 GitHub Actions 또는 로컬에서 렌더합니다.
v2 는 라이트 테마 + 굵은 타이포 + 한국어 AI 나레이션 + 배경 패드/효과음까지 들어간 "진짜 쇼츠" 버전입니다.

- 화면: `src/` (장면 3개 — 훅 / 비교 / 정리), 밝은 배경(`#F7F9FC`) + Pretendard 굵은 글씨 + 색 카드/막대
- 포스터: `posterUrl` 한 줄(선택) → 0초부터 화면을 가득 채우는 **히어로 배경** + 하단 스크림 위 헤드라인 (없으면 예전과 완전히 동일)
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

# 공식 포스터/스틸을 넣어서 렌더 (props 안의 posterUrl 로 넘긴다 — 워크플로에 별도 input 은 없다)
gh workflow run render-video.yml -R tokyonyang/Adsense --ref main \
  -f props_json="$(cat my-props-with-poster.json)" \
  -f preview_frames=0,90,150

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
| `posterCaption` | **선택** 포스터 아래 한 줄 출처 캡션(예: `넷플릭스 공식 스틸`). 히어로 하단에 표시 |
| `posterRatio` | **선택** 포스터 가로÷세로. 비우면 `prepare_audio.py` 가 이미지에서 재서 채운다 |
| `narration` | `{voice, rate, hook, compare, takeaway}` — TTS 문장과 보이스 설정 |
| `voiceboxUrl`, `voiceboxProfileId` | **선택** 이 둘이 다 있으면 edge-tts 대신 Voicebox 서버에서 나레이션을 만든다(아래 「Voicebox로 내레이션」). 주소·프로파일 ID 는 코드·커밋에 적지 않고 실행할 때만 넘긴다 |
| `audio` | `{voice:[{src, seconds}], bgm:{src, volume}, sfx:{...}}` — `prepare_audio.py` 가 채웁니다 |

`--props=props.resolved.json` 이 `defaultProps`를 통째로 덮어쓰므로, JSON에는 모든 필드를 넣습니다.
`audio` 가 없는 JSON 도 렌더되지만(장면당 7초 가정, 무음) 나레이션이 없으니 `narration` 을 함께 넣고 `npm run audio` 를 돌리세요.

## Voicebox로 내레이션 (선택)

`props.voiceboxUrl` 과 `props.voiceboxProfileId` 를 **둘 다** 넣으면 `prepare_audio.py` 가 그 서버로 나레이션을 만든다.
또는 같은 값을 환경변수 `VOICEBOX_URL` / `VOICEBOX_PROFILE_ID` 로 넘겨도 된다(props 가 우선) — Actions Secrets 로 넘기면 로그에서 가려진다.

1. `POST {url}/generate` (text, profile_id, language=ko, normalize=true) → `GET /history/{id}` 폴링 → `GET /audio/{id}` (WAV)
2. 앞뒤 무음을 10ms 프레임 RMS(적응형 문턱)로 잘라내고 loudnorm(-16 LUFS)으로 음량을 맞춰 `public/audio/voice-N.mp3`(24kHz 모노 64k) 저장
3. `voice-hashes.json` 에는 주소·프로파일 ID 대신 `engine: "voicebox"` + `voice_fp`(sha256 앞 16자)만 남긴다 — 목소리나 문장이 바뀌면 자동 재생성
4. 서버가 꺼져 있거나(터널 끊김) 생성이 실패하면 경고만 남기고 **세 문장 모두** edge-tts 로 폴백한다(목소리 섞임 방지, Step Summary 에 ⚠️)

CPU 백엔드에서 문장당 40~120초, 세 문장 5~6분 걸린다(문장당 상한 420초, 전체 900초). 주소·프로파일 ID 는 공개 저장소이므로
props 예시·문서·커밋에 값 자체를 적지 말고 실행할 때만(또는 Secret 으로) 넣는다.

## 포스터(선택) — `posterUrl` (1장면 히어로)

`posterUrl` 한 줄만 넣으면 **0프레임(영상 첫 장면)부터** 공식 포스터/스틸이 화면을 가득 채우고,
아래쪽 어두운 스크림 위에 헤드라인·큰 숫자·출처 캡션이 얹힙니다. 피드 첫 프레임과
유튜브가 자동으로 잡는 썸네일이 공식 비주얼로 바로 보이게 하는 것이 목적입니다.

```jsonc
{
  // ... 나머지 props 는 그대로 ...
  "posterUrl": "https://blogger.googleusercontent.com/.../bridgerton-s4-masquerade-still.jpg",
  "posterCaption": "넷플릭스 공식 스틸",
  "posterRatio": 1.5   // 생략 가능 — 생략하면 다운로드한 이미지 크기에서 자동 계산
}
```

- **0프레임에 바로 보입니다.** 1장면은 등장 페이드인을 끄고(`SceneShell fadeIn={false}`), 사진·헤드라인·
  큰 숫자가 첫 프레임부터 완성된 상태입니다. 퇴장 페이드(장면이 빠져나갈 때)만 남깁니다.
- **풀블리드 + 스크림.** 세로 포스터/정사각(비율 ≤ 1.15)은 `cover` 로 화면을 꽉 채우고(좌우만 조금 잘림),
  가로 스틸(비율 > 1.15)은 인물이 잘리지 않도록 **폭 100% 밴드**를 위에 크게 놓고 남는 자리는 같은 사진을
  크게 흐린 블리드로 메웁니다. 어느 쪽이든 위(브랜드 줄)·아래(헤드라인) 두 곳만 진한 그라데이션으로 덮어
  흰 글씨 대비를 지키고, 가운데는 사진이 살아 있습니다. 줌은 아주 느린 Ken Burns(1.035→1.11).
- **글자 크기는 자동.** 헤드라인은 가장 긴 줄이 904px 을 넘지 않는 크기를 고르고(3줄이면 한 단계 작게),
  큰 숫자는 자릿수에 따라 줄어듭니다(`2,395` 같은 금액도 한 줄). 내용은 아래에서 위로 쌓이므로
  글이 길어져도 잘리거나 브랜드 줄을 침범하지 않습니다.
- **브랜드 줄·블로그 주소는 자동 반전.** 히어로 구간에서는 흰 글씨 버전으로 바뀌고, 장면이 빠져나가는
  마지막 10프레임에서 라이트 버전과 교차 페이드합니다. 포스터 캡션과 주소가 같은 자리라
  주소는 히어로가 끝난 뒤(비교 장면 시작) 나타납니다.
- **2·3장면은 그대로.** 비교/정리 장면은 기존 라이트 테마 레이아웃을 손대지 않았습니다(배경 틴트만 유지).
- **`posterUrl` 이 없으면 예전과 1프레임도 다르지 않습니다**(렌더 픽셀 비교로 확인).
- **렌더 전에 미리 받습니다.** `posterUrl` 이 `http(s)://` 면 `scripts/prepare_audio.py` 가
  `public/poster.<ext>` 로 내려받고 props 경로를 그 파일로 바꿉니다(같은 URL 이면 재사용).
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
