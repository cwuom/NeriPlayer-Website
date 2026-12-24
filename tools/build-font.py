"""从 MiSans Bold 里取出标题用到的字，生成 assets/fonts/neri-display.woff2。

改过标题或歌词后重新跑一次：
  node tools/build.mjs && python tools/build-font.py <MiSans-Bold.woff2> && node tools/build.mjs
加 --check 只检查现有字体有没有缺字。需要 pip install fonttools brotli
"""
import sys
from html.parser import HTMLParser
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/fonts/neri-display.woff2"
TAGS = {"h1", "h2", "h3", "summary"}
CLASSES = {"nav__brand", "lyr", "split__tag", "lead__t", "rates", "dac", "dsp__name", "dsp__sets", "look__name", "undo__name", "merge", "get__btn", "mood", "hear", "fduo"}
VOID = {"img", "br", "meta", "link", "input", "use", "path", "rect", "circle", "hr"}


class Display(HTMLParser):
    """收集用标题字体显示的文字"""

    def __init__(self):
        super().__init__()
        self.stack, self.chars = [], set()

    def handle_starttag(self, tag, attrs):
        if tag in VOID:
            return
        names = set((dict(attrs).get("class") or "").split())
        self.stack.append((tag, tag in TAGS or bool(names & CLASSES)))

    def handle_startendtag(self, tag, attrs):
        pass

    def handle_endtag(self, tag):
        while self.stack and self.stack.pop()[0] != tag:
            pass

    def handle_data(self, data):
        if any(on for _, on in self.stack):
            self.chars |= set(data)


def wanted():
    p = Display()
    for page in ("index.html", "en/index.html", "404.html"):
        p.feed((ROOT / page).read_text("utf8"))
    ascii_ = {chr(c) for c in range(32, 127)}
    return {c for c in p.chars | ascii_ | set("’“”，。、！？：；…·—–自定义") if c.isprintable()}


chars = wanted()
if "--check" in sys.argv:
    missing = chars - {chr(c) for c in TTFont(OUT).getBestCmap()}
    if missing:
        sys.exit("标题字体缺字：" + "".join(sorted(missing)))
    print("标题字体不缺字")
else:
    options = subset.Options(flavor="woff2", layout_features=["kern", "liga", "palt"], hinting=False, desubroutinize=True)
    font = subset.load_font(sys.argv[1], options)
    tool = subset.Subsetter(options)
    tool.populate(text="".join(chars))
    tool.subset(font)
    subset.save_font(font, str(OUT), options)
    print(f"{len(chars)} 个字符，{OUT.stat().st_size / 1024:.1f} KB")
