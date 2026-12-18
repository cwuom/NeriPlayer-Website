"""把桌面端大图裁成能看清字的局部：给出大致范围，再按页面底色收紧到卡片边缘。

用法：python tools/capture/crop.py <截图目录>，读 desk/ 和 phone/，写 crop/ 和 strip/。需要 pillow、numpy
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

SRC = Path(sys.argv[1])
out = SRC / 'crop'
out.mkdir(exist_ok=True)
(SRC / 'strip').mkdir(exist_ok=True)


def rows(a, bg, axis):
    return (np.abs(a - bg).max(axis=2) > 3).any(axis=axis)


def card(im, box, first_only):
    x0, y0, x1, y1 = [v * 2 for v in box]
    a = np.asarray(im)[y0:y1, x0:x1].astype(int)
    bg = a[a.shape[0] // 2, 0]
    ys = np.flatnonzero(rows(a, bg, 1))
    top, bottom = ys[0], ys[-1] + 1
    if first_only:  # 只要最高的那张卡片：按空行切开再挑
        parts = np.split(ys, np.flatnonzero(np.diff(ys) > 8) + 1)
        best = max(parts, key=len)
        top, bottom = best[0], best[-1] + 1
    xs = np.flatnonzero(rows(a[top:bottom], bg, 0))
    return (x0 + xs[0], y0 + top, x0 + xs[-1] + 1, y0 + bottom)


BOX = {
    'effects': ((606, 170, 1244, 664), False),
    'mood': ((772, 64, 1250, 700), True),
    'stats': ((250, 122, 1250, 370), True),
}
for name, (box, first) in BOX.items():
    for lang in ('zh', 'en'):
        if (name, lang) == ('effects', 'en'):
            box = (606, 170, 1244, 708)
        im = Image.open(SRC / f'desk/{name}-light-{lang}.png').convert('RGB')
        b = card(im, box, first)
        print(name, lang, b, (b[2] - b[0]) // 2, (b[3] - b[1]) // 2)
        for theme in ('light', 'dark'):
            Image.open(SRC / f'desk/{name}-{theme}-{lang}.png').convert('RGB').crop(b).save(out / f'{name}-{theme}-{lang}.png')
for lang in ('zh', 'en'):
    for theme in ('light', 'dark'):
        Image.open(SRC / f'desk/together-{theme}-{lang}.png').convert('RGB').crop((660, 260, 1900, 1340)).save(out / f'together-{theme}-{lang}.png')
Image.open(SRC / 'phone/np-startrail-zh.png').convert('RGB').crop((0, 1484, 1344, 1764)).save(SRC / 'strip/hill.png')
