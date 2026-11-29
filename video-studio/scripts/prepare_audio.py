#!/usr/bin/env python3
"""블로그 쇼츠 오디오 준비 스크립트.

1) props 의 `narration` 문장 3개(훅 / 비교 / 정리)를 edge-tts 로 한국어 TTS 생성 → public/audio/voice-N.mp3
   - 보이스·속도·문장을 SHA-256 으로 지문내어 public/audio/voice-hashes.json 에 기록한다.
     기록과 다르면(= 다른 블로그 글 props) --force-tts 없이도 자동으로 다시 만든다.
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
import subprocess
import sys
import wave

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(ROOT, "public", "audio")
HASH_FILE = os.path.join(AUDIO_DIR, "voice-hashes.json")
HASH_VERSION = 1
MIN_MP3_BYTES = 2000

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


def audio_seconds(path):
    out = subprocess.run(
        [ffprobe_path(), "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path],
        capture_output=True,
        text=True,
        check=True,
    )
    return round(float(out.stdout.strip()), 3)


# ---------------------------------------------------------------- TTS
async def _tts_one(text, out_path, voice, rate):
    import edge_tts

    tmp = out_path + ".part"
    communicate = edge_tts.Communicate(text, voice, rate=rate)
    await communicate.save(tmp)
    os.replace(tmp, out_path)


# ------------------------------------------------------- TTS 지문(hash) 기록
def voice_hash(voice, rate, text):
    """같은 음성이 나오는 조건(보이스·속도·문장)을 하나의 지문으로 묶는다."""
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


def hash_entry(voice, rate, text, size):
    """이 mp3 가 어느 나레이션으로 만들어졌는지 남긴다(해시 + 사람이 읽을 짧은 문장)."""
    return {
        "hash": voice_hash(voice, rate, text),
        "voice": voice,
        "rate": rate,
        "chars": len(text),
        "text": text,
        "bytes": size,
    }


def check_voice(name, text, voice, rate, force, hashes):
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
    if saved != voice_hash(voice, rate, text):
        return True, "나레이션 문장/보이스 바뀜"
    saved_bytes = entry.get("bytes")
    if isinstance(saved_bytes, int) and saved_bytes != os.path.getsize(out_path):
        return True, "mp3 가 기록과 다름"
    return False, "기록 일치"


def synth_voice(texts, voice, rate, force, hashes, retries=3):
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

    props_path = args.props if os.path.isabs(args.props) else os.path.join(ROOT, args.props)
    with open(props_path, encoding="utf-8") as f:
        props = json.load(f)

    os.makedirs(AUDIO_DIR, exist_ok=True)

    # 배경음/효과음은 매번 같은 결과(고정 시드)로 다시 만든다 — 커밋된 파일과 동일.
    make_bgm(os.path.join(AUDIO_DIR, "bgm.wav"))
    make_whoosh(os.path.join(AUDIO_DIR, "sfx-whoosh.wav"))
    make_pop(os.path.join(AUDIO_DIR, "sfx-pop.wav"))
    make_chime(os.path.join(AUDIO_DIR, "sfx-chime.wav"))
    print("[audio] bgm.wav, sfx-whoosh.wav, sfx-pop.wav, sfx-chime.wav 생성")

    narration = props.get("narration") or {}
    voice = args.voice or narration.get("voice") or "ko-KR-SunHiNeural"
    rate = args.rate or narration.get("rate") or "+8%"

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
            should_render, reason = check_voice(name, text, voice, rate, False, hashes)
            if should_render:
                stale.append(f"{name}({reason})")
        if stale:
            print(f"[warn] --no-tts: 지금 나레이션과 맞지 않는 음성입니다 — {', '.join(stale)}", file=sys.stderr)
            note_step_summary(["⚠️ `--no-tts` 로 기존 음성을 재사용했습니다(나레이션 불일치): " + ", ".join(stale)])
        voice_status = ["reused"] * len(texts)
    else:
        voice_status = [s for _, s in synth_voice(texts, voice, rate, force=args.force_tts, hashes=hashes)]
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
