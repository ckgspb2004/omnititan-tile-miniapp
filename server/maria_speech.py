"""Maria speech service: Piper Russian TTS + audio-derived mouth timing.
Python 3.11+ standard library. Requires locally installed piper executable and
a legally obtained Russian Piper voice model on the existing server.
No external speech API, subscription, or credentials.
"""
import base64
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile
import wave
from maria_pico_adapter import PicoAdapter, PicoUnavailable, ENGINE as PICO_ENGINE, RESPONSE_ENGINE as PICO_RESPONSE_ENGINE
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = os.environ.get("MARIA_HOST", "127.0.0.1")
PORT = int(os.environ.get("MARIA_PORT", "8787"))
MODEL = os.environ.get("MARIA_PIPER_MODEL", "")
PIPER = os.environ.get("MARIA_PIPER_BIN", "piper")
ALLOWED_ORIGINS = frozenset(origin.strip() for origin in os.environ.get("MARIA_ALLOWED_ORIGIN", "").split(",") if origin.strip())
MAX_BODY = 4096
MAX_TEXT = 500
MAX_AUDIO = 4 * 1024 * 1024
PICO = PicoAdapter()


def mouth_cues(path):
    """Calculate 40ms RMS windows from the same PCM waveform sent to the client."""
    with wave.open(str(path), "rb") as wav:
        rate = wav.getframerate()
        channels = wav.getnchannels()
        width = wav.getsampwidth()
        if width != 2 or channels < 1:
            raise ValueError("Expected 16-bit PCM from Piper")
        step = max(1, int(rate * 0.04))
        levels = []
        while True:
            raw = wav.readframes(step)
            if not raw:
                break
            import array
            samples = array.array("h")
            samples.frombytes(raw[:len(raw) - len(raw) % 2])
            if not samples:
                break
            power = sum(int(samples[i]) ** 2 for i in range(0, len(samples), channels))
            count = max(1, len(samples) // channels)
            levels.append(math.sqrt(power / count) / 32768)
        duration = wav.getnframes() / rate
    if not levels:
        return [], duration
    reference = max(0.012, sorted(levels)[int(0.90 * (len(levels) - 1))])
    cues = [{"time": round(i * 0.04, 3), "open": round(min(1.0, max(0.0, (level / reference - 0.10) / 0.9)), 2)}
            for i, level in enumerate(levels)]
    return cues, round(duration, 3)


class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, value):
        body = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        origin = self.headers.get("Origin", "")
        if ALLOWED_ORIGINS and origin not in ALLOWED_ORIGINS:
            return self.send_json(403, {"error": "Origin not allowed"})
        self.send_response(204)
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        if self.path != "/health":
            return self.send_json(404, {"error": "Not found"})
        self.send_json(200, {"status": "ready" if MODEL and Path(MODEL).is_file() else "model_missing"})

    def do_POST(self):
        if self.path != "/api/maria/speech":
            return self.send_json(404, {"error": "Not found"})
        if ALLOWED_ORIGINS and self.headers.get("Origin", "") not in ALLOWED_ORIGINS:
            return self.send_json(403, {"error": "Origin not allowed"})
        lease = False
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0 or size > MAX_BODY:
                return self.send_json(413, {"error": "Request too large"})
            request = json.loads(self.rfile.read(size))
            if not isinstance(request, dict):
                return self.send_json(400, {"error": "Invalid request"})
            text = request.get("text", "")
            if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT:
                return self.send_json(400, {"error": "Text must be 1–500 characters"})
            engine = request.get("engine")
            if engine is not None and engine != PICO_ENGINE:
                return self.send_json(400, {"error": "Unknown engine"})
            experimental = engine == PICO_ENGINE
            if experimental and not PICO.enabled:
                return self.send_json(503, {"error": "Experimental voice unavailable"})
            if not experimental and (not MODEL or not Path(MODEL).is_file()):
                return self.send_json(503, {"error": "Russian voice model not configured"})
            if not PICO.acquire():
                return self.send_json(429, {"error": "Speech temporarily busy"})
            lease = True
            with tempfile.TemporaryDirectory(prefix="maria-tts-") as folder:
                audio = Path(folder) / "voice.wav"
                if experimental:
                    PICO.generate(text.strip(), audio)
                else:
                    subprocess.run([PIPER, "--model", MODEL, "--output_file", str(audio)],
                                   input=text.strip(), text=True, capture_output=True,
                                   timeout=30, check=True)
                if not audio.exists() or audio.stat().st_size > MAX_AUDIO:
                    return self.send_json(502, {"error": "Invalid audio output"})
                cues, duration = mouth_cues(audio)
                encoded = base64.b64encode(audio.read_bytes()).decode("ascii")
            result = {"audio": encoded, "mime": "audio/wav", "duration": duration, "cues": cues}
            if experimental: result["engine"] = PICO_RESPONSE_ENGINE
            self.send_json(200, result)
        except PicoUnavailable:
            self.send_json(503, {"error": "Experimental voice unavailable"})
        except (ValueError, json.JSONDecodeError):
            self.send_json(400, {"error": "Invalid request"})
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError, wave.Error):
            self.send_json(502, {"error": "Speech synthesis failed"})
        finally:
            if lease: PICO.release()

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
