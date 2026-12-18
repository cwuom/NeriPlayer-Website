#!/usr/bin/env python3
"""把「导入完成」截图里的三张专辑封面换成网站自己画的封面。

    python3 tools/capture/import-deck.py <完成页截图.png>...

完成页要真的搜到歌才会出现，拍下来带着别人的专辑图，不能放到网站上。
卡片的位置、角度、缩放照抄 App 的 PlaylistImportCoverDeck.kt，其余像素不动。
换好的图覆盖原文件；已经换过的会跳过。
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

COVERS = Path(__file__).resolve().parents[2] / 'assets/img/covers'
DP = 3           # 1344x2992，480dpi
CARD, CORNER = 142 * DP, 26 * DP
SS = 4           # 边缘抗锯齿用的放大倍数
# 先画的在下面：右、左、中
DECK = (('cat-soda', 68, 4, 11, .88), ('rain-radio', -68, 4, -11, .88), ('seaside-signal', 0, 0, 0, 1))
BADGE = (60, 62, 46)
DONE = 'deck'


def middle(image):
    """中间那张卡片在竖直方向上的中心：中轴线上第一处突变就是它的上边，深色主题里差别很小"""
    x, y = image.width // 2, 560
    while max(abs(a - b) for a, b in zip(image.getpixel((x, y)), image.getpixel((x, y + 3)))) < 14:
        y += 1
    return y + 3 + CARD // 2


def card(size, name, cx, cy, turn, scale):
    """一张圆角封面，和它在整张图上的蒙版"""
    side = round(CARD * scale) + 2    # 多一圈像素，盖住原来封面的毛边
    art = Image.open(COVERS / f'{name}.jpg').convert('RGB').resize((side, side), Image.LANCZOS)
    mask = Image.new('L', (side * SS, side * SS))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, side * SS - 1, side * SS - 1), CORNER * scale * SS, 255)
    mask = mask.resize((side, side), Image.LANCZOS)
    pad = side // 4
    layer, shape = Image.new('RGB', (side + pad * 2,) * 2), Image.new('L', (side + pad * 2,) * 2)
    layer.paste(art, (pad, pad))
    shape.paste(mask, (pad, pad))
    # 先把封面边缘往外铺开，旋转插值时才不会混进黑色
    for box, at in (((0, 0, side, 1), (pad, pad - 1)), ((0, side - 1, side, side), (pad, pad + side))):
        layer.paste(art.crop(box), at)
    for box, at in (((0, 0, 1, side), (pad - 1, pad)), ((side - 1, 0, side, side), (pad + side, pad))):
        layer.paste(art.crop(box), at)
    if turn:
        layer, shape = (i.rotate(-turn, Image.BICUBIC) for i in (layer, shape))
    at = (round(cx - layer.width / 2), round(cy - layer.height / 2))
    full, where = Image.new('RGB', size), Image.new('L', size)
    full.paste(layer, at)
    where.paste(shape, at)
    return full, where


def swap(path):
    source = Image.open(path)
    if source.info.get('Comment') == DONE:
        return '已经换过'
    original = source.convert('RGB')
    cx, cy = original.width // 2, middle(original)
    out, sides = original.copy(), Image.new('L', original.size)
    for name, dx, dy, turn, scale in DECK:
        art, mask = card(original.size, name, cx + dx * DP, cy + dy * DP, turn, scale)
        if scale == 1:
            # 中间这张落在两侧卡片上的影子，原图里的随旧封面一起没了
            shade = ImageChops.offset(mask, 0, 5 * DP).filter(ImageFilter.GaussianBlur(9 * DP)).point(lambda v: v * .42)
            out.paste((0, 0, 0), mask=ImageChops.multiply(shade, sides))
        out.paste(art, mask=mask)
        sides = ImageChops.lighter(sides, mask)
    bx, by, size = cx + BADGE[0] * DP, cy + BADGE[1] * DP, BADGE[2] * DP
    ring = Image.new('L', (size * SS, size * SS))
    ImageDraw.Draw(ring).ellipse((SS, SS, size * SS - SS, size * SS - SS), 255)
    box = (bx - size // 2, by - size // 2)
    out.paste(original.crop((*box, box[0] + size, box[1] + size)), box, ring.resize((size, size), Image.LANCZOS))
    from PIL.PngImagePlugin import PngInfo
    note = PngInfo()
    note.add_text('Comment', DONE)
    out.save(path, pnginfo=note)
    return f'卡片中心 y={cy}'


for file in sys.argv[1:]:
    print(Path(file).name, swap(file))
