#!/usr/bin/env python3
"""由演示曲算出页面里的波形和采样点，写到 src/shapes.mjs。

    python3 tools/build-shapes.py <演示曲.wav>

伴奏波形是歌曲真实的响度包络。演示曲里没有真人声，人声波形按逐字歌词的时间画成示意。
采样点取自歌曲里连续的一小段。需要 pip install numpy
"""
import json
import re
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
BARS = 168          # 波形条数
FROM, TO = 7.0, 56.5  # 取有歌词的这一段

with wave.open(sys.argv[1]) as w:
    rate = w.getframerate()
    pcm = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, w.getnchannels()).mean(1) / 32768

edges = np.linspace(FROM * rate, TO * rate, BARS + 1).astype(int)
level = np.array([np.sqrt(np.mean(pcm[a:b] ** 2)) for a, b in zip(edges, edges[1:])])
level = level / np.percentile(level, 98)
backing = np.clip(.22 + .78 * level ** 1.4, .1, 1)

song = (ROOT / "src/song.mjs").read_text("utf8")
words = []
for start, end, starts in re.findall(r"^  \[([\d.]+), ([\d.]+), \[[^\]]*\], \[([^\]]*)\]", song, re.M):
    t = [float(start), *map(float, starts.split(",")), float(end)]
    words += list(zip(t, t[1:]))
rnd = np.random.default_rng(7)
voice = np.full(BARS, .03)
mid = np.linspace(FROM, TO, BARS + 1)[:-1] + (TO - FROM) / BARS / 2
for a, b in words:
    peak = rnd.uniform(.55, 1)
    x = (mid - a) / max(b - a, .2)
    voice = np.maximum(voice, np.where((x > -.1) & (x < 1.15), peak * np.exp(-((x - .3) / .55) ** 2), 0))

N = 132             # 采样点数，挑上下起伏都饱满、又不太毛糙的一段
best, score = 0, -9
for i in range(int(8 * rate), int(50 * rate), 211):
    x = pcm[i:i + N]
    top = np.abs(x).max()
    if top < .12:
        continue
    turns = np.count_nonzero(np.diff(np.sign(x)))
    s = min(x.max(), -x.min()) / top - np.abs(np.diff(x)).mean() / top * 2 - abs(x.mean()) / top - abs(turns - 9) * .12
    if s > score:
        best, score = i, s
dots = pcm[best:best + N]
dots = dots / np.abs(dots).max()

ints = lambda a: json.dumps([int(round(x * 100)) for x in a], separators=(",", ":"))
(ROOT / "src/shapes.mjs").write_text(
    "// 由 tools/build-shapes.py 生成，数值都是百分比\n"
    f"export const VOICE = {ints(voice)};\nexport const BACKING = {ints(backing)};\nexport const SAMPLES = {ints(dots)};\n", "utf8")
print(f"波形 {BARS} 条，采样点 {len(dots)} 个")
