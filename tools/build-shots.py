#!/usr/bin/env python3
"""把两端的原始截图转成网站用的多尺寸 WebP。

    python3 tools/build-shots.py <截图目录>

目录结构：desk/<页面>-<light|dark>-<zh|en>.png（2560x1600），phone/<页面>-<zh|en>.png（1344x2992），
strip/ 和 crop/ 是局部裁切。
输出到 assets/img/app/，文件名带宽度；没有变化的文件不会重写。
"""
import sys
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path

from PIL import Image

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[1] / 'assets/img/app'
WIDTHS = {'desk': (960, 1600, 2400), 'phone': (420, 840), 'tablet': (960, 1600, 2400), 'strip': (840, 1260), 'crop': (640, 1280)}


def convert(job):
    path, kind = job
    image = Image.open(path).convert('RGB')
    total = 0
    for width in WIDTHS[kind]:
        height = round(image.height * width / image.width)
        data = BytesIO()
        image.resize((width, height), Image.LANCZOS).save(data, 'WEBP', quality=80 if width > 1000 else 84, method=6)
        target = OUT / f'{kind}-{path.stem}-{width}.webp'
        if not target.exists() or target.read_bytes() != data.getvalue():
            target.write_bytes(data.getvalue())
        total += len(data.getvalue())
    return total


OUT.mkdir(parents=True, exist_ok=True)
jobs = [(p, kind) for kind in WIDTHS for p in sorted((SRC / kind).glob('*.png'))]
with ThreadPoolExecutor(4) as pool:
    sizes = list(pool.map(convert, jobs))
print(f'{len(jobs)} 张截图，共 {sum(sizes) // 1024} KB')
