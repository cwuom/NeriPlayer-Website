"""把应用内置图标的矢量图层合成 SVG，只留自适应图标可见的中间 72dp。

用法：python tools/build-icons.py <NeriPlayer 源码目录>
"""
import sys
import re
import xml.etree.ElementTree as ET
from pathlib import Path

RES = Path(sys.argv[1]) / 'modules/common/src/main/res/drawable'
OUT = Path(__file__).resolve().parents[1] / 'assets/img/icons'
NS = '{http://schemas.android.com/apk/res/android}'
OUT.mkdir(parents=True, exist_ok=True)


def colour(value):
    m = re.fullmatch(r'#([0-9a-fA-F]{2})([0-9a-fA-F]{6})', value)
    if not m:
        return value, None
    return '#' + m[2], round(int(m[1], 16) / 255, 3)


def node(el):
    g = lambda k, d=None: el.get(NS + k, d)
    if el.tag == 'group':
        px, py = float(g('pivotX', '0')), float(g('pivotY', '0'))
        parts = [f"translate({float(g('translateX', '0')) + px:g} {float(g('translateY', '0')) + py:g})"]
        if g('rotation'):
            parts.append(f"rotate({g('rotation')})")
        parts.append(f"scale({g('scaleX', '1')} {g('scaleY', '1')})")
        if px or py:
            parts.append(f'translate({-px:g} {-py:g})')
        return f'<g transform="{"".join(parts)}">{"".join(map(node, el))}</g>'
    assert el.tag == 'path', el.tag
    out = [f'd="{g("pathData")}"']
    fill = g('fillColor')
    if fill:
        c, a = colour(fill)
        out.append(f'fill="{c}"' + (f' fill-opacity="{a}"' if a not in (None, 1) else ''))
    else:
        out.append('fill="none"')
    if g('fillType') == 'evenOdd':
        out.append('fill-rule="evenodd"')
    if g('strokeColor'):
        c, a = colour(g('strokeColor'))
        out.append(f'stroke="{c}" stroke-width="{g("strokeWidth", "0")}"' + (f' stroke-opacity="{a}"' if a not in (None, 1) else ''))
        for k, n in (('strokeLineCap', 'stroke-linecap'), ('strokeLineJoin', 'stroke-linejoin')):
            if g(k):
                out.append(f'{n}="{g(k)}"')
    return f'<path {" ".join(out)}/>'


for name in ('sakura', 'minimal', 'wave', 'ribbon', 'gold', 'vinyl', 'cassette', 'ink'):
    body = ''
    for layer in ('background', 'foreground'):
        root = ET.parse(RES / f'app_icon_{name}_{layer}.xml').getroot()
        assert root.get(NS + 'viewportWidth') == '108', name
        body += ''.join(map(node, root))
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72">{body}</svg>'
    (OUT / f'{name}.svg').write_text(svg, 'utf8')
    print(name, len(svg))
