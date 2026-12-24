#!/usr/bin/env python3
"""把桌面端自带的浏览器预览换成官网的演示歌曲。

    python3 tools/capture/desktop-demo.py <NeriPlayer-Desktop 副本>

只改副本里 src/dev/ 下的预览数据，正在开发的目录不要拿来跑。
桌面端改了预览数据、对不上时会直接报错，按报错的那一段改这里。
"""
import json
import re
import subprocess
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parents[2]
DEV = Path(sys.argv[1]).resolve() / "src/dev"
COVERS = ["startrail", "two-am", "polaris", "paper-planets", "seaside-signal", "daylight-route", "cat-soda", "low-orbit", "rain-radio", "goodnight-train", "two-am", "seaside-signal"]
SONG = json.loads(subprocess.run(
    ["node", "--input-type=module", "-e", "import(process.argv[1]).then(m => console.log(JSON.stringify(m.SONG)))", (SITE / "src/song.mjs").as_uri()],
    capture_output=True, text=True, check=True).stdout)

(DEV / "previewCovers.ts").write_text(f"""const KEYS = {json.dumps(COVERS)}
export const sampleCover = (i: number): string => `https://covers.neri.invalid/${{KEYS[i % KEYS.length]}}.jpg`
""")


class Source:
    def __init__(self, name):
        self.path = DEV / name
        self.text = self.path.read_text()

    def swap(self, old, new):
        assert old in self.text, f"{self.path.name} 里找不到：{old}"
        self.text = self.text.replace(old, new)

    def between(self, start, end, new):
        i = self.text.index(start)
        self.text = self.text[:i] + new + self.text[self.text.index(end, i):]


main = Source("browserPreview.ts")
main.between("const SAMPLE_TITLES = [", "function sampleTracks(", """const EN = new URLSearchParams(location.search).get('lang') === 'en'
const SAMPLE_TITLES = EN
  ? ['Startrail', '02:00 AM', 'Polaris', 'Paper Planets', 'Seaside Signal', 'Daylight Route', 'Cat & Soda', 'Low Orbit', 'After-Rain Radio', 'Goodnight, Train', 'Night Shift', 'Harbor Lights']
  : ['星轨', '02:00 AM', 'Polaris', 'Paper Planets', '海边的信号', '白昼航线', '猫与汽水', 'Low Orbit', '雨后电台', '晚安，列车', 'Night Shift', 'Harbor Lights']
const SAMPLE_ARTISTS = ['Neri Line', 'Lumen Drift', 'Northbound', 'Velvet Orbit', 'Glass Harbor', 'Sora Atlas', 'Soda Cat', 'Mellow Circuit', 'Paper Satellite', 'Neri Line', 'Lumen Drift', 'Glass Harbor']
const SAMPLE_ALBUMS = ['Startrail', 'Night Shift', 'Northbound', 'Orbit Diary', 'Harbor Lights', 'Atlas', 'Fizz', 'Circuit', 'Satellite FM', 'Startrail', 'Night Shift', 'Harbor Lights']
const SAMPLE_MS = [66000, 214000, 241000, 198000, 226000, 203000, 187000, 232000, 219000, 245000, 208000, 229000]
const LOCAL_NAMES: [string, number, number][] = EN
  ? [['Liked Songs', 10, 0], ['Night drive', 42, 1], ['Rainy afternoon', 27, 8], ['Neri Line', 16, 9], ['Focus', 63, 7], ['City Pop', 38, 5], ['Weekend morning', 21, 6], ['By the sea', 19, 4]]
  : [['我喜欢的音乐', 10, 0], ['夜间行车', 42, 1], ['下雨的午后', 27, 8], ['Neri Line', 16, 9], ['专注', 63, 7], ['City Pop', 38, 5], ['周末清晨', 21, 6], ['海边', 19, 4]]
const NET_NAMES = EN
  ? ['Late-night commute', 'Rainy window', 'Lo-fi for focus', 'City pop drive', 'Starlit train', 'Weekend morning', 'Galgame OST', 'Soft piano']
  : ['深夜通勤', '雨天的窗边', '专注 Lo-fi', 'City Pop 兜风', '星空列车', '周末清晨', 'Galgame 原声', '轻钢琴']

""")
main.swap("`Album ${index % 7}`", "SAMPLE_ALBUMS[index % SAMPLE_ALBUMS.length]")
main.swap("String(100 + (index % 7))", "String(100 + (index % 10))")
for rate in ("150_000 + index * 7_000", "180_000 + index * 5_000", "180_000 + index * 6_000"):
    main.swap(rate, "SAMPLE_MS[index % SAMPLE_MS.length]")
main.between("  return ['通勤路上'", "/** 最近打开过的歌单", """  return LOCAL_NAMES.map(([name, count, cover], index) => ({
    id: String(index + 1), name, track_count: count, trackCount: count,
    cover_url: sampleCover(cover), coverUrl: sampleCover(cover), created_at: Date.now() - index * 3_600_000,
  }))
}

""")
main.between("  return [\n    { source: 'local', id: '1' }", "function neteaseSongs(", """  const net = (id: string, name: number, cover: number, trackCount: number) => ({ source: 'netease', id, name: NET_NAMES[name], trackCount, coverUrl: sampleCover(cover) })
  const local = (id: number) => ({ source: 'local', id: String(id), name: LOCAL_NAMES[id - 1][0], trackCount: LOCAL_NAMES[id - 1][1], coverUrl: sampleCover(LOCAL_NAMES[id - 1][2]) })
  return [local(2), net('901', 4, 9, 40), local(6), net('902', 2, 7, 43), local(4), net('903', 6, 6, 35)]
    .map((playlist, index) => ({ ...playlist, lastOpenedAt: Date.now() - index * 3_600_000, openCount: 6 - index }))
}

""")
main.text = re.sub(r"  const names = \['城市夜行'.*?\n", "  const names = NET_NAMES\n", main.text)
main.swap("creator: { nickname: 'Preview' }", "creator: { nickname: 'NeriPlayer' }")
main.swap("'夜里开车时听的歌。慢一点，留一点空白。'", "EN ? 'Demo songs from the NeriPlayer PV.' : '曲目是 NeriPlayer PV 里的示例曲。'")
main.swap("['根据你常听的歌曲推荐', '超 80% 人播放', '小众佳作']", "EN ? ['Based on what you play', 'Most people finish it', 'Hidden gem'] : ['根据你常听的歌曲推荐', '超 80% 人播放', '小众佳作']")
main.swap("nickname: loggedIn ? 'Preview' : null", "nickname: loggedIn ? 'Neri' : null")
main.swap("path: '/Users/preview/Music'", "path: '/Users/neri/Music'")
main.swap("neteaseSongs(full ? 40 : 12) }", "neteaseSongs(24).slice(songSections.indexOf(source) * 2 + 3).slice(0, 12) }")
# 每首歌只出现一次
main.swap("return sampleTracks(16)", "return sampleTracks(10)")
main.swap("return sampleTracks(18).map", "return sampleTracks(10).map")
main.swap("{ day: 4, week: 9, month: 15, year: 21, all: 24 }", "{ day: 4, week: 8, month: 10, year: 10, all: 10 }")
main.path.write_text(main.text)

player = Source("previewPlayer.ts")
player.between("const LYRIC_LINES = [", "const engine = {", f"""const RAW: [number, number, string[], number[], string][] = {json.dumps(SONG, ensure_ascii=False)}
function sampleLyrics() {{
  return RAW.map(([from, to, words, rest, translation]) => {{
    const starts = [from, ...rest]
    return {{
      startMs: Math.round(from * 1000), durationMs: Math.round((to - from) * 1000), text: words.join(''), translation, roman: null,
      words: words.map((text, i) => ({{ startMs: Math.round(starts[i] * 1000), durationMs: Math.round(((starts[i + 1] ?? to) - starts[i]) * 1000), text }})),
    }}
  }})
}}

""")
player.path.write_text(player.text)
server = Source("previewServer.ts")
server.between("const ALBUMS = [", "const ARTISTS", """const EN = new URLSearchParams(location.search).get('lang') === 'en'
const ALBUMS = ['Startrail', 'Night Shift', 'Northbound', 'Orbit Diary', 'Harbor Lights', 'Atlas', 'Fizz', 'Circuit', 'Satellite FM', EN ? 'Goodnight, Train' : '晚安，列车']
""")
server.between("const ARTISTS = [", "\ninterface PreviewServer", """const ARTISTS = ['Neri Line', 'Lumen Drift', 'Northbound', 'Velvet Orbit', 'Glass Harbor', 'Sora Atlas', 'Soda Cat', 'Mellow Circuit', 'Paper Satellite', 'Neri Line']
""")
server.swap("label: '家里的 NAS'", "label: EN ? 'Home server' : '家里的服务器'")
server.swap("index % 6 === 5 ? null : sampleCover(index)", "sampleCover(index)")
server.path.write_text(server.text)
print("换好了：", DEV)
