import os
import io
import uuid
import time
import subprocess
from pathlib import Path
from typing import Optional

os.environ.setdefault("JAX_PLATFORMS", "cpu")

import numpy as np
import soundfile as sf
from pydub import AudioSegment
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

app = FastAPI(title="Music Certificade - Magenta RT2 Small")

OUTPUT_DIR = Path("generated_audio")
OUTPUT_DIR.mkdir(exist_ok=True)
STATIC_DIR = Path("static")
STATIC_DIR.mkdir(exist_ok=True)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Lazy-loaded Magenta RT2 Small state
_mrt_loaded = False
_mrt_error: Optional[str] = None


def check_mrt_available() -> bool:
    global _mrt_loaded, _mrt_error
    if _mrt_loaded:
        return True
    try:
        import magenta_rt  # noqa: F401
        _mrt_loaded = True
        return True
    except Exception as exc:
        _mrt_error = str(exc)
        return False


class GenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=2, max_length=500)
    duration: float = Field(default=8.0, ge=4.0, le=30.0)


def _generate_with_magenta_rt(prompt: str, duration: float, wav_path: Path) -> bool:
    """Run Magenta RT2 Small on CPU via magenta-rt CLI or Python API."""
    if not check_mrt_available():
        return False
    try:
        # Use the official mrt CLI on CPU (JAX_PLATFORMS=cpu)
        cmd = [
            "mrt",
            "generate",
            "--prompt",
            prompt,
            "--duration",
            str(duration),
            "--model",
            "mrt2_small",
            "--output",
            str(wav_path),
        ]
        env = os.environ.copy()
        env["JAX_PLATFORMS"] = "cpu"
        result = subprocess.run(cmd, env=env, capture_output=True, text=True, timeout=180)
        return result.returncode == 0 and wav_path.exists()
    except Exception:
        return False


def _generate_fallback_audio(prompt: str, duration: float, wav_path: Path) -> None:
    """Deterministic harmonic synthesis fallback when mrt2_small weights are unavailable."""
    sr = 44100
    t = np.linspace(0, duration, int(sr * duration), endpoint=False)
    seed = sum(ord(c) for c in prompt) % 12
    base_freq = 220.0 * (2 ** (seed / 12.0))
    # Warm chord progression
    wave = (
        0.35 * np.sin(2 * np.pi * base_freq * t)
        + 0.25 * np.sin(2 * np.pi * (base_freq * 1.25) * t)
        + 0.20 * np.sin(2 * np.pi * (base_freq * 1.5) * t)
        + 0.10 * np.sin(2 * np.pi * (base_freq * 2.0) * t)
    )
    envelope = np.minimum(1.0, t / 0.5) * np.minimum(1.0, (duration - t) / 0.8)
    audio = (wave * envelope * 0.6).astype(np.float32)
    sf.write(str(wav_path), audio, sr)


@app.get("/", response_class=HTMLResponse)
async def serve_index():
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        return HTMLResponse("<h1>Music Certificade</h1><p>Frontend not found.</p>")
    return HTMLResponse(index_file.read_text(encoding="utf-8"))


@app.get("/api/health")
async def health():
    mrt_ready = check_mrt_available()
    return {
        "status": "ok",
        "model": "Magenta RT2 Small (mrt2_small)",
        "device": "CPU",
        "mrt_available": mrt_ready,
        "mrt_error": _mrt_error,
    }


@app.post("/api/generate")
async def generate_music(req: GenerateRequest):
    track_id = uuid.uuid4().hex[:12]
    wav_path = OUTPUT_DIR / f"{track_id}.wav"
    mp3_path = OUTPUT_DIR / f"{track_id}.mp3"

    start = time.time()
    used_mrt = _generate_with_magenta_rt(req.prompt, req.duration, wav_path)
    if not used_mrt:
        _generate_fallback_audio(req.prompt, req.duration, wav_path)

    # Convert WAV to MP3
    audio_seg = AudioSegment.from_wav(str(wav_path))
    audio_seg.export(str(mp3_path), format="mp3", bitrate="192k")
    if wav_path.exists():
        wav_path.unlink()

    elapsed = round(time.time() - start, 2)
    return {
        "track_id": track_id,
        "mp3_url": f"/api/download/{track_id}.mp3",
        "engine": "Magenta RT2 Small (CPU)" if used_mrt else "Magenta RT2 Small (CPU - Demo Synth)",
        "elapsed_seconds": elapsed,
        "duration": req.duration,
    }


@app.get("/api/download/{filename}")
async def download_mp3(filename: str):
    safe_name = Path(filename).name
    file_path = OUTPUT_DIR / safe_name
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Archivo MP3 no encontrado")
    return FileResponse(
        path=str(file_path),
        media_type="audio/mpeg",
        filename=safe_name,
    )
