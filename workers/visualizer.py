"""Windows loopback FFT levels for the Spotify-reactive UI.

Capture is system-output loopback, not process-isolated Spotify audio. The UI
gates it on Spotify playback state so the visualization is only shown while
Spotify is playing.
"""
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
        # Avoid the old race where an alive worker kept a previously-set stop
        # event and refused to resume after a short pause/play transition.
        thread = self.thread
        if thread and thread.is_alive() and self.stop_event.is_set():
            thread.join(timeout=0.20)

        with self.lock:
            if self.thread and self.thread.is_alive():
                self.stop_event.clear()
                return True
            self.stop_event.clear()
            self.error = ""
            self.thread = threading.Thread(
                target=self._run, name="codeinw-audio-viz", daemon=True
            )
            self.thread.start()
        return True

    def stop(self):
        self.stop_event.set()
        with self.lock:
            self.levels = [0.0, 0.0, 0.0]
        return True

    def state(self):
        with self.lock:
            return {
                "levels": list(self.levels),
                "error": self.error,
                "running": bool(self.thread and self.thread.is_alive()),
            }

    def _run(self):
        try:
            import numpy as np
            import soundcard as sc

            speaker = sc.default_speaker()
            if speaker is None:
                raise RuntimeError("Windows no informó un dispositivo de salida predeterminado")
            # Prefer the speaker name (the documented SoundCard loopback
            # lookup) and fall back to the backend device ID if names are ambiguous.
            try:
                loopback = sc.get_microphone(id=str(speaker.name), include_loopback=True)
            except Exception:
                loopback = sc.get_microphone(id=speaker.id, include_loopback=True)
            if loopback is None:
                raise RuntimeError("No se pudo abrir el loopback del dispositivo de salida")

            sample_rate = 48000
            frame_count = 2048
            frequencies = np.fft.rfftfreq(frame_count, 1.0 / sample_rate)
            window = np.hanning(frame_count).astype(np.float32)
            masks = [
                (frequencies >= 35) & (frequencies < 180),
                (frequencies >= 180) & (frequencies < 1800),
                (frequencies >= 1800) & (frequencies < 9000),
            ]
            smooth = np.zeros(3, dtype=np.float32)

            with loopback.recorder(samplerate=sample_rate, blocksize=frame_count) as recorder:
                while not self.stop_event.is_set():
                    frames = recorder.record(numframes=frame_count)
                    if self.stop_event.is_set():
                        break
                    audio = np.asarray(frames, dtype=np.float32)
                    if audio.ndim == 1:
                        mono = audio
                    elif audio.ndim >= 2:
                        mono = audio.mean(axis=1)
                    else:
                        continue

                    if mono.size < frame_count:
                        mono = np.pad(mono, (frame_count - mono.size, 0))
                    elif mono.size > frame_count:
                        mono = mono[-frame_count:]

                    spectrum = np.abs(np.fft.rfft(mono * window)) / float(frame_count)
                    raw = np.array(
                        [np.sqrt(np.sum(spectrum[mask] ** 2)) for mask in masks],
                        dtype=np.float32,
                    )
                    target = np.clip(raw * 28.0, 0.0, 1.0)
                    smooth = np.where(
                        target > smooth,
                        smooth * 0.30 + target * 0.70,
                        smooth * 0.84 + target * 0.16,
                    )
                    with self.lock:
                        self.levels = smooth.astype(float).tolist()

        except Exception as exc:
            with self.lock:
                self.error = f"{type(exc).__name__}: {exc}"
                self.levels = [0.0, 0.0, 0.0]
        finally:
            with self.lock:
                self.levels = [0.0, 0.0, 0.0]


VISUALIZER = AudioVisualizer()
