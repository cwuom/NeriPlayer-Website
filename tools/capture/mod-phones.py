"""把模组画进播放页截图，每个模组一张手机图，直接写到 assets/img/app/。

用法：python tools/capture/mod-phones.py <NeriPlayer 源码目录>
着色器取自源码里自带的模组，画法用源码的 docs/images/readme/mods.py，和 README 的图一致。需要 skia-python、numpy、pillow
"""
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(sys.argv[1]).resolve() / 'docs/images/readme'))
import mods  # noqa: E402

APP = Path(__file__).resolve().parents[2] / 'assets/img/app'
for lang in ('zh', 'en'):
    for song, mod, seconds, given in mods.PHONES:
        page = mods.played(APP, song, mod, seconds, given, lang).convert('RGB')
        for width in (420, 840):
            page.resize((width, round(page.height * width / page.width)), Image.LANCZOS).save(APP / f'phone-mod-{mod}-{lang}-{width}.webp', 'WEBP', quality=84, method=6)
