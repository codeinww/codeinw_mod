"""Audio loopback FFT levels for music-reactive UI (optional deps)."""
from __future__ import annotations
import threading

class AudioVisualizer:
    def __init__(self):
        self.lock = threading.Lock()
        self.stop_event = threading.Event()
        self.thread = None
        self.levels = [0.0, 0.0, 0.0]
        self.error = ""

    def start(self):
        if self.thread and self.thread.is_alive():
            return
        self.stop_event.clear()
        self.error = ""
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

    def stop(self):
        self.stop_event.set()
        with self.lock:
            self.levels = [0.0, 0.0, 0.0]

    def state(self):
        with self.lock:
            return {"levels": list(self.levels), "error": self.error}

    def _run(self):
        try:
            import numpy as np
            import soundcard as sc
            speaker = sc.default_speaker()
            mic = sc.get_microphone(id=speaker.id, include_loopback=True)
            rate = 48000
            size = 2048
            freq = np.fft.rfftfreq(size, 1 / rate)
            window = np.hanning(size)
            smooth = np.zeros(3)
            bands = [(35, 180), (180, 1800), (1800, 9000)]
            masks = [(freq >= lo) & (freq < hi) for lo, hi in bands]
            with mic.recorder(samplerate=rate, blocksize=size) as rec:
                while not self.stop_event.is_set():
                    data = rec.record(numframes=size)
                    mono = np.asarray(data).reshape(size, -1).mean(axis=1)
                    spectrum = np.abs(np.fft.rfft(mono * window)) / size
                    raw = np.array([np.sqrt(np.sum(spectrum[m] ** 2)) for m in masks])
                    target = np.clip(raw * 18.0, 0, 1)
                    smooth = np.where(
                        target > smooth,
                        smooth * 0.35 + target * 0.65,
                        smooth * 0.85 + target * 0.15,
                    )
                    with self.lock:
                        self.levels = smooth.tolist()
        except Exception as exc:
            with self.lock:
                self.error = str(exc)
                self.levels = [0.0, 0.0, 0.0]
        finally:
            with self.lock:
                self.levels = [0.0, 0.0, 0.0]

VISUALIZER = AudioVisualizer()
