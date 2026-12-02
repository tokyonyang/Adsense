#!/usr/bin/env python3
"""블로그 쇼츠 오디오 준비 스크립트.

1) props 의 `narration` 문장 3개(훅 / 비교 / 정리)를 음성으로 생성 → public/audio/voice-N.mp3
   - props 에 `voiceboxUrl` + `voiceboxProfileId` 가 있으면 먼저 세현님 PC 의 Voicebox 서버로 만든다
     (생성 → 앞뒤 무음 정밀 트림 → 음량 정규화 → mp3). 서버가 꺼져 있거나 실패하면 edge-tts 로 자동 폴백.
   - 그 외에는 edge-tts 로 한국어 TTS (voiceboxUrl 이 비어 있는 기본 경로).
   - 보이스·속도·문장(Voicebox 는 주소+프로파일)을 SHA-256 으로 지문내어 public/audio/voice-hashes.json 에 기록한다.
     기록과 다르면(= 다른 블로그 글 props, 다른 목소리) --force-tts 없이도 자동으로 다시 만든다.
   - TTS 가 네트워크 문제로 실패할 때만 기존 mp3 를 그대로 쓴다(그 사실을 경고로 남긴다).
2) 배경 패드(bgm.wav)와 전환 효과음(whoosh / pop / chime)을 numpy 로 합성 (외부 음원 없음)
3) ffprobe 로 실제 음성 길이를 재서 props 의 `audio` 블록(장면별 초)을 채워 넣는다.
4) 장면 길이/총 프레임/미리보기 프레임을 계산해 출력한다 (src/timeline.ts 와 같은 식).

사용:
  python3 scripts/prepare_audio.py --props props/sample.json
  python3 scripts/prepare_audio.py --props props/sample.json --no-tts   # 기존 음성 재사용(오프라인)
"""
import argparse
import asyncio
import glob
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import wave

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(ROOT, "public", "audio")
PUBLIC_DIR = os.path.join(ROOT, "public")
HASH_FILE = os.path.join(AUDIO_DIR, "voice-hashes.json")
HASH_VERSION = 1
MIN_MP3_BYTES = 2000

# 포스터(선택) — 원격 URL 을 렌더 전에 public/poster.<ext> 로 내려받아 둔다.
POSTER_STEM = "poster"
POSTER_EXTS = ("jpg", "png", "webp", "gif", "avif")
POSTER_MAX_BYTES = 25 * 1024 * 1024
POSTER_MIN_BYTES = 1500
POSTER_UA = "Mozilla/5.0 (compatible; video-studio/1.0; +https://github.com/tokyonyang/Adsense)"

# Voicebox(선택) — 세현님 PC 의 로컬 TTS 서버. props 의 voiceboxUrl/voiceboxProfileId 가 있을 때만 쓴다.
# 주소·프로파일 ID 는 코드에 두지 않는다(공개 저장소). 로그에도 그대로 찍지 않는다.
VOICEBOX_POLL_TIMEOUT = 420   # 문장 하나 생성 대기 상한(초). CPU 백엔드에서 문장당 40~90초.
VOICEBOX_TOTAL_BUDGET = 900   # 세 문장 전체 상한(초). 넘으면 남은 문장은 edge-tts 폴백.
VOICEBOX_HTTP_TIMEOUT = 60
VOICEBOX_MP3_BITRATE = "64k"
VOICEBOX_MP3_RATE = 24000
TRIM_PAD = 0.05               # 트림 후 남기는 여유(초)

FPS = 30
LEAD_FRAMES = 12   # 장면 시작 후 음성 시작까지 여백
TAIL_FRAMES = 20   # 음성 종료 후 여백
MIN_SCENE_FRAMES = 84
OVERLAP_FRAMES = 0  # 장면 간 겹침 없음(배경으로 빠졌다 들어옴)
OUTRO_FRAMES = 24

SR = 44100
SCENE_KEYS = ["hook", "compare", "takeaway"]


# ---------------------------------------------------------------- ffprobe
def ffprobe_path():
    env = os.environ.get("FFPROBE")
    if env and os.path.exists(env):
        return env
    cands = sorted(glob.glob(os.path.join(ROOT, "node_modules", "@remotion", "compositor-*", "ffprobe")))
    for c in cands:
        if os.access(c, os.X_OK):
            return c
    return "ffprobe"


def ffmpeg_path():
    env = os.environ.get("FFMPEG")
    if env and os.path.exists(env):
        return env
    cands = sorted(glob.glob(os.path.join(ROOT, "node_modules", "@remotion", "compositor-*", "ffmpeg")))
    for c in cands:
        if os.access(c, os.X_OK):
            return c
    return "ffmpeg"


def audio_seconds(path):
    out = subprocess.run(
        [ffprobe_path(), "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path],
        capture_output=True,
        text=True,
        check=True,
    )
    return round(float(out.stdout.strip()), 3)


# ---------------------------------------------------------------- 포스터(선택)
def sniff_image_ext(data):
    """파일 앞머리 바이트로 이미지 종류를 판별한다(HTML 오류 페이지를 걸러내기 위해)."""
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if data[4:12] in (b"ftypavif", b"ftypavis"):
        return "avif"
    return None


def _jpeg_size(data):
    i, n = 2, len(data)
    while i < n - 9:
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        if marker == 0xFF:
            i += 1
            continue
        if marker in (0xD8, 0xD9, 0x01) or 0xD0 <= marker <= 0xD7:
            i += 2
            continue
        seg_len = int.from_bytes(data[i + 2 : i + 4], "big")
        if seg_len < 2:
            return None
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            h = int.from_bytes(data[i + 5 : i + 7], "big")
            w = int.from_bytes(data[i + 7 : i + 9], "big")
            return w, h
        i += 2 + seg_len
    return None


def _webp_size(data):
    chunk = data[12:16]
    if chunk == b"VP8X":
        w = int.from_bytes(data[24:27], "little") + 1
        h = int.from_bytes(data[27:30], "little") + 1
        return w, h
    if chunk == b"VP8 ":
        if data[23:26] != b"\x9d\x01\x2a":
            return None
        w = int.from_bytes(data[26:28], "little") & 0x3FFF
        h = int.from_bytes(data[28:30], "little") & 0x3FFF
        return w, h
    if chunk == b"VP8L":
        bits = int.from_bytes(data[21:25], "little")
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    return None


def image_size(data):
    """가로, 세로만 헤더에서 읽는다(Pillow 없이). 모르면 None."""
    try:
        ext = sniff_image_ext(data)
        if ext == "png":
            return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
        if ext == "gif":
            return int.from_bytes(data[6:8], "little"), int.from_bytes(data[8:10], "little")
        if ext == "jpg":
            return _jpeg_size(data)
        if ext == "webp":
            return _webp_size(data)
    except (IndexError, ValueError):
        return None
    return None


def _poster_stale_files(keep):
    return [
        os.path.join(PUBLIC_DIR, f)
        for f in os.listdir(PUBLIC_DIR)
        if f.startswith(POSTER_STEM + ".") and f != keep
    ]


def prepare_poster(props):
    """props.posterUrl 이 원격 URL 이면 public/poster.<ext> 로 내려받고 경로를 바꿔 둔다.

    - 렌더 단계에서 원격 서버를 다시 부르지 않으므로 CI 네트워크가 흔들려도 결과가 같다.
    - 이미 받은 URL 이면(public/poster.url 의 지문과 같음) 다시 받지 않는다.
    - 내려받기에 실패하면 posterUrl 을 그대로 둔다(Remotion 이 직접 불러오는 길도 남겨 둔다).
    """
    url = props.get("posterUrl")
    if not isinstance(url, str) or not url.strip():
        return
    url = url.strip()
    if not re.match(r"^https?://", url, re.I):
        print(f"[poster] 로컬 경로 사용: {url}")
        return

    marker = os.path.join(PUBLIC_DIR, f"{POSTER_STEM}.url")
    known = None
    if os.path.exists(marker):
        try:
            with open(marker, encoding="utf-8") as f:
                known = f.read().strip()
        except OSError:
            known = None
    if known == url:
        cached = [e for e in POSTER_EXTS if os.path.exists(os.path.join(PUBLIC_DIR, f"{POSTER_STEM}.{e}"))]
        if cached:
            ext = cached[0]
            props["posterUrl"] = f"{POSTER_STEM}.{ext}"
            print(f"[poster] 이미 받아 둔 파일 재사용: public/{POSTER_STEM}.{ext}")
            _fill_poster_meta(props)
            return

    data = None
    for attempt in range(1, 4):
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": POSTER_UA, "Accept": "image/*,*/*;q=0.8"},
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = resp.read(POSTER_MAX_BYTES + 1)
            break
        except Exception as exc:  # noqa: BLE001 - 네트워크/HTTP 무엇이든 다음 시도로
            print(f"[poster] 다운로드 실패({attempt}/3): {exc}", file=sys.stderr)
            time.sleep(1.5 * attempt)

    if not data:
        print("[warn] 포스터를 내려받지 못했습니다 — posterUrl 을 원격 URL 그대로 둡니다.", file=sys.stderr)
        note_step_summary([f"⚠️ 포스터 다운로드 실패: {url}"])
        return
    if len(data) > POSTER_MAX_BYTES:
        print(f"[warn] 포스터가 너무 큽니다({len(data)} bytes) — 원격 URL 그대로 둡니다.", file=sys.stderr)
        return

    ext = sniff_image_ext(data)
    if not ext:
        print(
            "[warn] 내려받은 내용이 이미지가 아닙니다(HTML 오류 페이지 가능) — posterUrl 을 그대로 둡니다.",
            file=sys.stderr,
        )
        note_step_summary([f"⚠️ 포스터가 이미지가 아님: {url}"])
        return
    if len(data) < POSTER_MIN_BYTES:
        print(f"[warn] 포스터 파일이 너무 작습니다({len(data)} bytes) — 그대로 쓰되 확인이 필요합니다.", file=sys.stderr)

    os.makedirs(PUBLIC_DIR, exist_ok=True)
    name = f"{POSTER_STEM}.{ext}"
    target = os.path.join(PUBLIC_DIR, name)
    tmp = target + ".part"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, target)
    for stale in _poster_stale_files(name):
        try:
            os.remove(stale)
        except OSError:
            pass
    with open(marker, "w", encoding="utf-8") as f:
        f.write(url + "\n")

    props["posterUrl"] = name
    size = image_size(data)
    shape = f"{size[0]}x{size[1]}" if size else "크기 미상"
    print(f"[poster] {url}\n[poster] → public/{name} ({len(data)} bytes, {shape})")
    _fill_poster_meta(props, size)
    note_step_summary([f"🖼️ 포스터 내려받음: public/{name} ({shape})"])


def _fill_poster_meta(props, size=None):
    """posterRatio 가 비어 있으면 이미지에서 잰 비율로 채운다(카드가 잘리지 않게)."""
    current = props.get("posterRatio")
    if isinstance(current, (int, float)) and current > 0:
        return
    if size is None:
        path = os.path.join(PUBLIC_DIR, str(props.get("posterUrl")))
        try:
            with open(path, "rb") as f:
                size = image_size(f.read(200_000))
        except OSError:
            size = None
    if size and size[0] and size[1]:
        props["posterRatio"] = round(size[0] / size[1], 4)
        print(f"[poster] posterRatio={props['posterRatio']} (이미지 {size[0]}x{size[1]})")


# ---------------------------------------------------------------- Voicebox (선택)
#
# props 에 voiceboxUrl / voiceboxProfileId 가 둘 다 있을 때만 이 경로를 쓴다.
#   1) POST {url}/generate  {text, profile_id, language:"ko", normalize:true}  → {id}
#   2) GET  {url}/history/{id}  → status: generating | completed | failed
#   3) GET  {url}/audio/{id}    → WAV 24kHz mono 16bit
#   4) 앞뒤 무음 정밀 트림 + 음량 정규화(loudnorm) → public/audio/voice-N.mp3
# 주소나 프로파일 ID 는 로그·지문 파일·커밋 어디에도 그대로 남기지 않는다(지문은 sha256 앞 16자만).

def voicebox_fingerprint(url, profile_id):
    """목소리가 바뀌면 mp3 지문도 바뀌도록 URL+프로파일을 해시한 짧은 값만 남긴다."""
    payload = "%s|%s" % (url.rstrip("/"), profile_id)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]


def mask_secret(text, secrets):
    """오류 메시지에 섞여 나오는 서버 주소를 지운다 — Actions 로그는 공개된다."""
    out = str(text)
    for secret in secrets:
        if secret:
            out = out.replace(secret, "***").replace(secret.rstrip("/"), "***")
    return out


def _voicebox_request(url, payload=None, timeout=VOICEBOX_HTTP_TIMEOUT):
    data = None
    headers = {"User-Agent": "video-studio/1.0 (+https://github.com/tokyonyang/Adsense)"}
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data else "GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _voicebox_json(url, payload=None, timeout=VOICEBOX_HTTP_TIMEOUT):
    raw = _voicebox_request(url, payload=payload, timeout=timeout)
    return json.loads(raw.decode("utf-8"))


def voicebox_ready(base):
    """서버가 응답하고 모델이 올라와 있는지. PC 꺼짐/터널 끊김은 여기서 걸러진다."""
    health = _voicebox_json(base + "/health", timeout=20)
    status = str(health.get("status") or "").lower()
    if status not in ("healthy", "ok"):
        raise RuntimeError("health status=%s" % (status or "?"))
    return health


def voicebox_generate_wav(base, profile_id, text, out_wav, poll_timeout, deadline):
    """문장 하나를 생성해 WAV 로 받는다. 완료까지 폴링한다."""
    started = _voicebox_json(
        base + "/generate",
        payload={"text": text, "profile_id": profile_id, "language": "ko", "normalize": True},
        timeout=90,
    )
    gid = started.get("id")
    if not gid:
        raise RuntimeError("generate 응답에 id 가 없습니다")
    print("[voicebox] 요청 %s (%d자)" % (gid[:8], len(text)))

    t0 = time.time()
    info = {}
    while True:
        info = _voicebox_json(base + "/history/" + gid)
        status = str(info.get("status") or "").lower()
        if status == "completed":
            break
        if status in ("failed", "cancelled"):
            raise RuntimeError("status=%s error=%s" % (status, info.get("error")))
        if time.time() - t0 > poll_timeout or time.time() > deadline:
            raise TimeoutError("생성 대기 초과(%ds) %s" % (int(time.time() - t0), gid[:8]))
        time.sleep(3.0)

    data = _voicebox_request(base + "/audio/" + gid, timeout=180)
    if len(data) < 1000 or data[:4] != b"RIFF":
        raise RuntimeError("오디오 응답이 WAV 가 아닙니다(%d bytes)" % len(data))
    tmp = out_wav + ".part"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, out_wav)
    print("[voicebox] 완료 %s gen=%ss audio=%ss" % (gid[:8], int(time.time() - t0), info.get("duration")))
    return {"id": gid, "duration": info.get("duration"), "gen_seconds": round(time.time() - t0, 1)}


def read_wav(path):
    """생성된 WAV(모노 16bit) 전체 샘플을 numpy 로 읽는다."""
    with wave.open(path, "rb") as f:
        channels, width, rate, count = f.getnchannels(), f.getsampwidth(), f.getframerate(), f.getnframes()
        raw = f.readframes(count)
    if width != 2:
        raise RuntimeError("지원하지 않는 WAV 샘플 폭: %d bytes" % width)
    data = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    if channels > 1:
        data = data.reshape(-1, channels).mean(axis=1)
    return data, rate


def wav_trim_span(path):
    """앞뒤 무음을 10ms 프레임 RMS 로 찾아 (샘플, 샘플레이트, 시작, 길이, 설명) 을 돌려준다.

    무음 바닥과 음성 피크의 중간(35%)을 문턱으로 잡아 녹음마다 다른 노이즈 플로어에 맞춘다
    (예: 음성 -18dB / 바닥 -52dB → 문턱 약 -40dB). ffmpeg silencedetect 는 빌드·임계값에 따라
    결과가 달라져서(공개 저장소의 Remotion 번들 ffmpeg 등) 같은 입력에도 결과가 흔들린다.
    """
    data, rate = read_wav(path)
    duration = len(data) / float(rate)
    frame = max(1, int(rate * 0.01))
    frames = len(data) // frame
    if frames < 10:
        return data, rate, 0.0, duration, "유지(짧은 파일)"
    chunk = data[: frames * frame].reshape(frames, frame)
    db = 20.0 * np.log10(np.maximum(np.sqrt(np.mean(chunk ** 2, axis=1)), 1e-6))
    floor = float(np.percentile(db, 10))
    speech = float(np.percentile(db, 95))
    if speech - floor < 10.0:
        return data, rate, 0.0, duration, "유지(음성/무음 구분 약함: %.0f~%.0fdB)" % (floor, speech)
    threshold = floor + (speech - floor) * 0.35
    voiced = np.where(db > threshold)[0]
    if not len(voiced):
        return data, rate, 0.0, duration, "유지(음성 미검출)"
    step = frame / float(rate)
    start = max(0.0, voiced[0] * step - TRIM_PAD)
    end = min(duration, (voiced[-1] + 1) * step + TRIM_PAD)
    if end - start < 0.4:
        return data, rate, 0.0, duration, "유지(구간 과소)"
    return (
        data,
        rate,
        round(start, 3),
        round(end - start, 3),
        "%.2fs~%.2fs (문턱 %.0fdB)" % (start, end, threshold),
    )


def peak_db(data, rate, start, span):
    """트림 구간의 피크(dBFS). loudnorm 을 못 쓰는 ffmpeg 에서는 이 값으로 볼륨을 맞춘다."""
    seg = data[int(start * rate): int((start + span) * rate)]
    if not len(seg):
        return None
    return 20.0 * math.log10(max(float(np.max(np.abs(seg))), 1e-6))


def encode_voice_mp3(wav, mp3, start, dur, peak=None):
    """트림한 구간을 음량 정규화해 24kHz 모노 mp3 로 저장. loudnorm 실패 시 피크 기준 볼륨 보정."""
    # 확장자를 .mp3 로 유지해야 muxer 를 고를 수 있다(.part 로 끝나면 "Invalid argument").
    tmp = os.path.splitext(mp3)[0] + ".tmp.mp3"
    head = [
        ffmpeg_path(), "-hide_banner", "-loglevel", "error", "-y",
        "-ss", "%.3f" % start, "-t", "%.3f" % dur, "-i", wav,
    ]
    tail = [
        "-ac", "1", "-ar", str(VOICEBOX_MP3_RATE),
        "-c:a", "libmp3lame", "-b:a", VOICEBOX_MP3_BITRATE, tmp,
    ]
    proc = subprocess.run(
        head + ["-af", "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=%d" % VOICEBOX_MP3_RATE] + tail,
        capture_output=True,
        text=True,
    )
    if proc.returncode == 0 and os.path.exists(tmp) and os.path.getsize(tmp) > MIN_MP3_BYTES:
        os.replace(tmp, mp3)
        return
    loudnorm_error = "%s %s" % (proc.returncode, (proc.stderr or "").strip()[-200:])
    # loudnorm 을 지원하지 않는 ffmpeg(Remotion 번들 등)를 위한 피크 기반 폴백
    if peak is None:
        gain_filter = "aresample=%d" % VOICEBOX_MP3_RATE
    else:
        gain = max(-18.0, min(12.0, -1.5 - peak))
        gain_filter = "volume=%.1fdB,aresample=%d" % (gain, VOICEBOX_MP3_RATE)
        print("[voicebox] loudnorm 사용 불가 — 피크 %.1fdB 기준 %+.1fdB 보정" % (peak, gain))
    proc = subprocess.run(head + ["-af", gain_filter] + tail, capture_output=True, text=True)
    if proc.returncode == 0 and os.path.exists(tmp) and os.path.getsize(tmp) > MIN_MP3_BYTES:
        os.replace(tmp, mp3)
        return
    raise RuntimeError("mp3 인코딩 실패: %s %s" % (loudnorm_error, (proc.stderr or "").strip()[-200:]))


def voicebox_to_mp3(base, profile_id, text, mp3_path, poll_timeout, deadline):
    """한 문장: 생성 → WAV → 앞뒤 무음 트림 → 음량 정규화 → mp3."""
    tmpdir = tempfile.mkdtemp(prefix="voicebox-")
    try:
        wav = os.path.join(tmpdir, "take.wav")
        info = voicebox_generate_wav(base, profile_id, text, wav, poll_timeout, deadline)
        data, rate, start, span, how = wav_trim_span(wav)
        raw = round(len(data) / float(rate), 3)
        encode_voice_mp3(wav, mp3_path, start, span, peak_db(data, rate, start, span))
        out = audio_seconds(mp3_path)
        print(
            "[voicebox] %s 원본 %.2fs → 트림 %s (%.2fs) → mp3 %.2fs"
            % (os.path.basename(mp3_path), raw, how, span, out)
        )
        info.update({"raw_seconds": raw, "trim_start": start, "trim_seconds": span, "mp3_seconds": out})
        return info
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


# ---------------------------------------------------------------- TTS
async def _tts_one(text, out_path, voice, rate):
    import edge_tts

    tmp = out_path + ".part"
    communicate = edge_tts.Communicate(text, voice, rate=rate)
    await communicate.save(tmp)
    os.replace(tmp, out_path)


# ------------------------------------------------------- TTS 지문(hash) 기록
def voice_hash(voice, rate, text, voicebox_fp=None):
    """같은 음성이 나오는 조건(보이스·속도·문장, 또는 Voicebox 프로파일·문장)을 하나의 지문으로 묶는다."""
    if voicebox_fp:
        payload = json.dumps({"voicebox": voicebox_fp, "text": text}, ensure_ascii=False, sort_keys=True)
    else:
        payload = json.dumps({"voice": voice, "rate": rate, "text": text}, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def load_hashes():
    hashes = {"version": HASH_VERSION, "entries": {}}
    if not os.path.exists(HASH_FILE):
        return hashes
    try:
        with open(HASH_FILE, encoding="utf-8") as f:
            raw = json.load(f)
    except (OSError, json.JSONDecodeError) as exc:
        print(
            f"[warn] voice-hashes.json 을 읽지 못했습니다({exc}). 기존 mp3 는 문장 확인이 안 되므로 다시 만듭니다.",
            file=sys.stderr,
        )
        return hashes
    entries = raw.get("entries") if isinstance(raw, dict) else None
    if isinstance(entries, dict):
        hashes["entries"] = entries
    return hashes


def save_hashes(hashes):
    hashes["version"] = HASH_VERSION
    tmp = HASH_FILE + ".part"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(hashes, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")
    os.replace(tmp, HASH_FILE)


def hash_entry(voice, rate, text, size, voicebox_fp=None):
    """이 mp3 가 어느 나레이션으로 만들어졌는지 남긴다(해시 + 사람이 읽을 짧은 문장).

    Voicebox 를 쓴 경우 서버 주소·프로파일 ID 대신 해시 앞자리(voice_fp)만 남긴다 —
    이 파일은 공개 저장소에 커밋된다.
    """
    entry = {
        "hash": voice_hash(voice, rate, text, voicebox_fp),
        "chars": len(text),
        "text": text,
        "bytes": size,
    }
    if voicebox_fp:
        entry["engine"] = "voicebox"
        entry["voice_fp"] = voicebox_fp
    else:
        entry["engine"] = "edge-tts"
        entry["voice"] = voice
        entry["rate"] = rate
    return entry


def check_voice(name, text, voice, rate, force, hashes, voicebox_fp=None):
    """(다시 만들어야 하는가, 사유). mp3 가 없거나 문장/보이스/파일이 기록과 다르면 다시 만든다."""
    out_path = os.path.join(AUDIO_DIR, name)
    exists = os.path.exists(out_path) and os.path.getsize(out_path) > MIN_MP3_BYTES
    if not exists:
        return True, "mp3 없음"
    if force:
        return True, "--force-tts"
    entry = (hashes.get("entries") or {}).get(name) or {}
    saved = entry.get("hash")
    if not saved:
        return True, "해시 기록 없음"
    if saved != voice_hash(voice, rate, text, voicebox_fp):
        if voicebox_fp and entry.get("voice_fp") and entry.get("voice_fp") != voicebox_fp:
            return True, "Voicebox 목소리 바뀜"
        if voicebox_fp and entry.get("engine") != "voicebox":
            return True, "Voicebox 로 전환"
        return True, "나레이션 문장/보이스 바뀜"
    saved_bytes = entry.get("bytes")
    if isinstance(saved_bytes, int) and saved_bytes != os.path.getsize(out_path):
        return True, "mp3 가 기록과 다름"
    return False, "기록 일치"


def synth_edge_tts(texts, voice, rate, force, hashes, retries=3):
    """문장이 바뀌면 자동으로 다시 만들고, TTS 네트워크 실패 시에만 기존 mp3 를 쓴다."""
    results = []
    entries = hashes.setdefault("entries", {})
    touched = False
    for i, text in enumerate(texts, start=1):
        name = f"voice-{i}.mp3"
        out_path = os.path.join(AUDIO_DIR, name)
        exists = os.path.exists(out_path) and os.path.getsize(out_path) > MIN_MP3_BYTES
        should_render, reason = check_voice(name, text, voice, rate, force, hashes)
        if not should_render:
            print(f"[tts] {name}: 재사용 ({reason})")
            results.append((out_path, "kept"))
            continue
        print(f"[tts] {name}: 재생성 ({reason})")
        last_error = None
        for attempt in range(retries):
            try:
                asyncio.run(_tts_one(text, out_path, voice, rate))
                last_error = None
                break
            except Exception as exc:  # noqa: BLE001 - 네트워크/서비스 오류를 모두 같은 방식으로 처리
                last_error = exc
                print(f"[warn] TTS 실패 ({name}, 시도 {attempt + 1}/{retries}): {exc}", file=sys.stderr)
        if last_error is None:
            entries[name] = hash_entry(voice, rate, text, os.path.getsize(out_path))
            touched = True
            results.append((out_path, "generated"))
            continue
        if exists:
            # 실패한 파일의 해시 기록은 건드리지 않는다 — 다음 실행에서 같은 문장으로 다시 시도한다.
            results.append((out_path, "kept-after-error"))
            print(f"[warn] {name} 는 기존 파일을 사용합니다(지금 나레이션과 문장이 다를 수 있음).", file=sys.stderr)
        else:
            raise SystemExit(f"TTS 생성 실패, 기존 파일도 없음: {name}")
    if touched:
        save_hashes(hashes)
        print(f"[tts] {os.path.relpath(HASH_FILE, ROOT)} 갱신")
    return results


def synth_voicebox(texts, force, hashes, url, profile_id):
    """Voicebox 로 세 문장을 만든다. 한 문장이라도 실패하면 예외를 그대로 올려보낸다(호출자 폴백)."""
    base = url.rstrip("/")
    fp = voicebox_fingerprint(base, profile_id)
    voicebox_ready(base)
    print(f"[voicebox] 서버 준비됨 — 프로파일 지문 {fp}")
    deadline = time.time() + VOICEBOX_TOTAL_BUDGET
    results = []
    entries = hashes.setdefault("entries", {})
    touched = False
    for i, text in enumerate(texts, start=1):
        name = f"voice-{i}.mp3"
        out_path = os.path.join(AUDIO_DIR, name)
        should_render, reason = check_voice(name, text, None, None, force, hashes, voicebox_fp=fp)
        if not should_render:
            print(f"[voicebox] {name}: 재사용 ({reason})")
            results.append((out_path, "kept"))
            continue
        print(f"[voicebox] {name}: 생성 ({reason})")
        voicebox_to_mp3(base, profile_id, text, out_path, VOICEBOX_POLL_TIMEOUT, deadline)
        entries[name] = hash_entry(None, None, text, os.path.getsize(out_path), voicebox_fp=fp)
        touched = True
        results.append((out_path, "generated"))
    if touched:
        save_hashes(hashes)
        print(f"[voicebox] {os.path.relpath(HASH_FILE, ROOT)} 갱신")
    return results


def synth_voice(texts, voice, rate, force, hashes, voicebox=None):
    """Voicebox 가 지정되어 있으면 먼저 시도하고, 어떤 이유로든 실패하면 edge-tts 로 통째로 폴백한다."""
    if voicebox:
        url = voicebox.get("url") or ""
        try:
            return synth_voicebox(texts, force=force, hashes=hashes, url=url, profile_id=voicebox.get("profile_id"))
        except Exception as exc:  # noqa: BLE001 - PC 꺼짐·터널 끊김·생성 오류를 모두 같은 방식으로 처리
            reason = mask_secret(exc, [url])
            print(f"[warn] Voicebox 실패 — edge-tts 로 폴백합니다: {reason}", file=sys.stderr)
            note_step_summary([f"⚠️ Voicebox 실패 → edge-tts 폴백: {reason[:300]}"])
            # 문장마다 목소리가 섞이지 않게 세 문장을 모두 edge-tts 로 다시 만든다(지문 불일치라 재생성된다).
            force = True
    return synth_edge_tts(texts, voice, rate, force=force, hashes=hashes)


def note_step_summary(lines):
    """GitHub Actions 화면(Step Summary)에도 폴백 사실을 남긴다."""
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not path:
        return
    try:
        with open(path, "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
    except OSError:
        pass


# ---------------------------------------------------------------- WAV
def write_wav(path, samples, sr=SR):
    data = np.clip(samples, -1.0, 1.0)
    pcm = (data * 32767.0).astype("<i2")
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(sr)
        f.writeframes(pcm.tobytes())


def envelope(n, sr, attack, release):
    env = np.ones(n, dtype=np.float64)
    a = min(int(attack * sr), n)
    r = min(int(release * sr), n)
    if a > 0:
        env[:a] = np.linspace(0.0, 1.0, a) ** 1.6
    if r > 0:
        env[-r:] *= np.linspace(1.0, 0.0, r) ** 1.4
    return env


def one_pole_lowpass(x, sr, cutoff):
    alpha = 1.0 - math.exp(-2.0 * math.pi * cutoff / sr)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += alpha * (v - acc)
        y[i] = acc
    return y


def make_bgm(path):
    """4개 코드가 4초씩 도는 16초 앰비언트 패드. 음성 아래 -25dB 수준의 조용한 배경."""
    chord_s = 4.0
    chords = [
        [110.00, 164.81, 246.94, 261.63],  # Am9
        [87.31, 130.81, 164.81, 220.00],   # Fmaj7
        [130.81, 196.00, 246.94, 329.63],  # Cmaj7
        [98.00, 146.83, 196.00, 329.63],   # G6
    ]
    total = int(chord_s * len(chords) * SR)
    buf = np.zeros(total, dtype=np.float64)
    t_axis = np.arange(int(chord_s * SR)) / SR

    for idx, chord in enumerate(chords):
        start = int(idx * chord_s * SR)
        n = int(chord_s * SR)
        env = envelope(n, SR, attack=0.9, release=1.4)
        voice = np.zeros(n, dtype=np.float64)
        for j, freq in enumerate(chord):
            amp = 0.30 if j == 0 else 0.18
            voice += amp * np.sin(2 * np.pi * freq * t_axis)
            voice += 0.22 * amp * np.sin(2 * np.pi * freq * 2 * t_axis + 0.7)
            voice += amp * 0.35 * np.sin(2 * np.pi * (freq * 1.0025) * t_axis + 1.3)
        voice *= env
        buf[start:start + n] += voice[: n]

    # 아주 옅은 공기감(하이패스 성분의 노이즈), 그리고 완만한 저역 통과
    rng = np.random.default_rng(7)
    air = rng.standard_normal(total)
    air = air - one_pole_lowpass(air, SR, 1800.0)
    buf = buf + 0.015 * air

    buf = one_pole_lowpass(buf, SR, 1400.0)
    lfo = 0.94 + 0.06 * np.sin(2 * np.pi * 0.07 * np.arange(total) / SR)
    buf = buf * lfo

    peak = np.max(np.abs(buf)) or 1.0
    buf = buf / peak * 0.55
    write_wav(path, buf)


def make_whoosh(path):
    """장면 전환용 바람 소리 — 밴드가 위에서 아래로 스윽 내려온다."""
    dur = 0.55
    n = int(dur * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(11)
    noise = rng.standard_normal(n)

    # 시간에 따라 컷오프가 내려가는 1차 저역 필터를 직접 계산
    cutoff = 4200.0 * np.exp(-3.2 * t) + 350.0
    alpha = 1.0 - np.exp(-2.0 * np.pi * cutoff / SR)
    y = np.zeros(n)
    acc = 0.0
    for i in range(n):
        acc += alpha[i] * (noise[i] - acc)
        y[i] = acc
    y = y - one_pole_lowpass(y, SR, 220.0)

    env = np.exp(-6.0 * t) * (1.0 - np.exp(-90.0 * t))
    y = y * env
    y = y / (np.max(np.abs(y)) or 1.0) * 0.5
    write_wav(path, y)


def make_pop(path):
    """큰 숫자가 튀어나올 때의 짧은 톡."""
    dur = 0.16
    n = int(dur * SR)
    t = np.arange(n) / SR
    freq = 720.0 * np.exp(-14.0 * t) + 300.0
    phase = 2 * np.pi * np.cumsum(freq) / SR
    tone = np.sin(phase) * np.exp(-16.0 * t)
    click = np.zeros(n)
    click[: int(0.004 * SR)] = np.linspace(0.6, 0.0, int(0.004 * SR))
    y = tone * 0.8 + click * 0.25
    y = y / (np.max(np.abs(y)) or 1.0) * 0.45
    write_wav(path, y)


def make_chime(path):
    """마무리 장면의 옅은 벨."""
    dur = 1.1
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for freq, amp, decay in [(1046.5, 0.5, 3.4), (2093.0, 0.22, 5.2), (3136.0, 0.10, 7.0)]:
        y += amp * np.sin(2 * np.pi * freq * t) * np.exp(-decay * t)
    y *= 1.0 - np.exp(-260.0 * t)
    y = y / (np.max(np.abs(y)) or 1.0) * 0.38
    write_wav(path, y)


# ---------------------------------------------------------------- 타임라인
def build_timeline(seconds_list):
    durations = []
    for sec in seconds_list:
        frames = LEAD_FRAMES + int(math.ceil(sec * FPS)) + TAIL_FRAMES
        durations.append(max(MIN_SCENE_FRAMES, frames))
    starts = [0]
    for d in durations[:-1]:
        starts.append(starts[-1] + d - OVERLAP_FRAMES)
    total = starts[-1] + durations[-1] + OUTRO_FRAMES
    return starts, durations, total


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--props", default="props/sample.json")
    parser.add_argument("--voice", default=None, help="edge-tts 보이스 (기본: props.narration.voice)")
    parser.add_argument("--rate", default=None, help="말하기 속도 (기본: props.narration.rate)")
    parser.add_argument("--no-tts", action="store_true", help="TTS 를 다시 만들지 않고 기존 mp3 재사용")
    parser.add_argument("--force-tts", action="store_true", help="기존 mp3 가 있어도 다시 생성")
    args = parser.parse_args()

    try:
        sys.stdout.reconfigure(line_buffering=True)  # Voicebox 생성처럼 오래 걸리는 단계가 Actions 로그에 바로 보이게
    except (AttributeError, ValueError):
        pass

    props_path = args.props if os.path.isabs(args.props) else os.path.join(ROOT, args.props)
    with open(props_path, encoding="utf-8") as f:
        props = json.load(f)

    os.makedirs(AUDIO_DIR, exist_ok=True)

    # 포스터(선택)는 TTS 와 무관하게 항상 먼저 받아 둔다 — --no-tts 경로에서도 그대로 쓴다.
    prepare_poster(props)

    # 배경음/효과음은 매번 같은 결과(고정 시드)로 다시 만든다 — 커밋된 파일과 동일.
    make_bgm(os.path.join(AUDIO_DIR, "bgm.wav"))
    make_whoosh(os.path.join(AUDIO_DIR, "sfx-whoosh.wav"))
    make_pop(os.path.join(AUDIO_DIR, "sfx-pop.wav"))
    make_chime(os.path.join(AUDIO_DIR, "sfx-chime.wav"))
    print("[audio] bgm.wav, sfx-whoosh.wav, sfx-pop.wav, sfx-chime.wav 생성")

    narration = props.get("narration") or {}
    voice = args.voice or narration.get("voice") or "ko-KR-SunHiNeural"
    rate = args.rate or narration.get("rate") or "+8%"

    # Voicebox(선택): props 의 voiceboxUrl + voiceboxProfileId 가 둘 다 있을 때만 쓴다.
    # 주소는 지문/로그/커밋에 남기지 않는다. props.resolved.json 에서도 바로 지운다.
    raw_url = props.pop("voiceboxUrl", None)
    raw_profile = props.pop("voiceboxProfileId", None)
    vb_url = raw_url.strip() if isinstance(raw_url, str) else ""
    vb_profile = raw_profile.strip() if isinstance(raw_profile, str) else ""
    if not (vb_url and vb_profile):
        # props 를 쓸 수 없을 때의 보조 경로: 워크플로가 secrets 를 env 로 넘기면 Actions 가 로그에서 가린다.
        env_url = (os.environ.get("VOICEBOX_URL") or "").strip()
        env_profile = (os.environ.get("VOICEBOX_PROFILE_ID") or "").strip()
        if env_url and env_profile:
            vb_url, vb_profile = env_url, env_profile
            print("[voicebox] 환경변수 VOICEBOX_URL/VOICEBOX_PROFILE_ID 사용")
    voicebox = None
    if vb_url and vb_profile:
        if re.match(r"^https?://", vb_url, re.I):
            voicebox = {"url": vb_url, "profile_id": vb_profile}
            print(f"[voicebox] 사용 — 프로파일 지문 {voicebox_fingerprint(vb_url, vb_profile)}")
        else:
            print("[warn] voiceboxUrl 이 http(s) 주소가 아닙니다 — edge-tts 를 씁니다.", file=sys.stderr)
    elif vb_url or vb_profile:
        print("[warn] voiceboxUrl/voiceboxProfileId 는 둘 다 있어야 합니다 — edge-tts 를 씁니다.", file=sys.stderr)

    texts = [(narration.get(key) or "").strip() for key in SCENE_KEYS]
    missing = [SCENE_KEYS[i] for i, t in enumerate(texts) if not t]
    if missing:
        raise SystemExit(f"props.narration 에 문장이 없습니다: {missing}")
    for key, text in zip(SCENE_KEYS, texts):
        print(f"[narration:{key}] {text}")

    hashes = load_hashes()

    if args.no_tts:
        stale = []
        for i, text in enumerate(texts, start=1):
            name = f"voice-{i}.mp3"
            path = os.path.join(AUDIO_DIR, name)
            if not os.path.exists(path):
                raise SystemExit(f"--no-tts 인데 기존 음성이 없습니다: {path}")
            should_render, reason = check_voice(
                name, text, voice, rate, False, hashes,
                voicebox_fp=voicebox_fingerprint(voicebox["url"], voicebox["profile_id"]) if voicebox else None,
            )
            if should_render:
                stale.append(f"{name}({reason})")
        if stale:
            print(f"[warn] --no-tts: 지금 나레이션과 맞지 않는 음성입니다 — {', '.join(stale)}", file=sys.stderr)
            note_step_summary(["⚠️ `--no-tts` 로 기존 음성을 재사용했습니다(나레이션 불일치): " + ", ".join(stale)])
        voice_status = ["reused"] * len(texts)
    else:
        voice_status = [s for _, s in synth_voice(texts, voice, rate, force=args.force_tts, hashes=hashes, voicebox=voicebox)]
        stale = [f"voice-{i}.mp3" for i, s in enumerate(voice_status, start=1) if s == "kept-after-error"]
        if stale:
            note_step_summary(["⚠️ TTS 재생성 실패로 기존 음성을 사용했습니다: " + ", ".join(stale)])

    seconds = []
    voices = []
    for i, status in enumerate(voice_status, start=1):
        path = os.path.join(AUDIO_DIR, f"voice-{i}.mp3")
        sec = audio_seconds(path)
        seconds.append(sec)
        voices.append({"src": f"audio/voice-{i}.mp3", "seconds": sec})
        print(f"[audio] voice-{i}.mp3 {sec:.2f}s ({status})")

    # 이미 잡혀 있는 음량은 유지하고, 없을 때만 기본값을 쓴다.
    prev = props.get("audio") or {}
    prev_bgm = prev.get("bgm") or {}
    prev_sfx = prev.get("sfx") or {}

    def sfx(key, src, default):
        return {"src": src, "volume": (prev_sfx.get(key) or {}).get("volume", default)}

    props["audio"] = {
        "voice": voices,
        "bgm": {"src": "audio/bgm.wav", "volume": prev_bgm.get("volume", 0.20)},
        "sfx": {
            "transition": sfx("transition", "audio/sfx-whoosh.wav", 0.30),
            "pop": sfx("pop", "audio/sfx-pop.wav", 0.22),
            "chime": sfx("chime", "audio/sfx-chime.wav", 0.26),
        },
    }

    with open(props_path, "w", encoding="utf-8") as f:
        json.dump(props, f, ensure_ascii=False, indent=2)
        f.write("\n")

    starts, durations, total = build_timeline(seconds)
    preview = [
        starts[0] + int(durations[0] * 0.78),
        starts[1] + int(durations[1] * 0.62),
        starts[2] + int(durations[2] * 0.58),
    ]
    summary = {
        "fps": FPS,
        "voice_seconds": seconds,
        "scene_starts": starts,
        "scene_frames": durations,
        "total_frames": total,
        "duration_seconds": round(total / FPS, 2),
        "preview_frames": preview,
    }
    print("[timeline] " + json.dumps(summary, ensure_ascii=False))

    github_env = os.environ.get("GITHUB_ENV")
    if github_env:
        with open(github_env, "a", encoding="utf-8") as f:
            f.write(f"PREVIEW_FRAMES={','.join(str(x) for x in preview)}\n")


if __name__ == "__main__":
    main()
