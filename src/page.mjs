import { SONG, SONG_LENGTH, IDLE_AT } from './song.mjs';
import { BANDS, CHAIN, PRESETS, bandX, path, response } from '../assets/js/dsp.mjs';
import { VOICE, BACKING, SAMPLES } from './shapes.mjs';

const GH = 'https://github.com/cwuom/NeriPlayer';
const GD = 'https://github.com/cwuom/NeriPlayer-Desktop';
const esc = s => String(s).replace(/&(?!\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function render({ lang, data, asset }) {
  const en = lang === 'en';
  const t = (zh, english) => en ? english : zh;
  const root = en ? '../' : '';
  const a = path => root + asset(path);
  const ic = (id, cls = '') => `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const shot = en ? 'en' : 'zh';

  /* ---------- 图片 ---------- */
  const img = (name, widths, sizes, alt, o = {}) => {
    const src = w => a(`assets/img/app/${name}-${w}.webp`);
    const [w, h] = o.size || [1280, 800];
    return `<img src="${src(widths[Math.min(1, widths.length - 1)])}" srcset="${widths.map(x => `${src(x)} ${x}w`).join(', ')}" sizes="${sizes}" width="${w}" height="${h}" alt="${esc(alt)}"${o.eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${o.attr ? ' ' + o.attr : ''}>`;
  };
  const DESK = '(max-width:720px) 94vw, (max-width:1400px) 90vw, 1240px';
  const desk = (name, alt, sizes = DESK) =>
    img(`desk-${name}-light-${shot}`, [960, 1600, 2400], sizes, alt, { attr: 'data-light' }) +
    img(`desk-${name}-dark-${shot}`, [960, 1600, 2400], sizes, alt, { attr: 'data-dark' });
  const crop = (name, size, sizes, alt) => ['light', 'dark'].map(th => img(`crop-${name}-${th}-${shot}`, [640, 1280], sizes, alt, { size, attr: `data-${th}` })).join('');
  // 跟着网站深浅色换的手机截图
  const duo = (name, sizes, alt) => ['light', 'dark'].map(th => img(`phone-${name}-${shot}-${th}`, [420, 840], sizes, alt, { size: [1344, 2992], attr: `data-${th}` })).join('');
  const phone = (name, alt, o = {}) => `<div class="phone">${img(`phone-${name}-${shot}`, [420, 840], o.sizes || '(max-width:720px) 60vw, 300px', alt, { size: [1344, 2992], ...o })}</div>`;
  const dots = '<span class="win__dots" aria-hidden="true"><i></i><i></i><i></i></span>';

  /* ---------- 歌词 ---------- */
  const zhWords = i => SONG[i][2].map((w, n) => {
    const starts = [SONG[i][0], ...SONG[i][3]];
    const end = n + 1 < starts.length ? starts[n + 1] : SONG[i][1];
    return `<span class="w" style="--n:${n};--d:${Math.min(end - starts[n], .6).toFixed(2)}s">${w.trim()}</span>${/ $/.test(w) ? ' ' : ''}`;
  }).join('');
  const enWords = i => SONG[i][4].split(' ').map((w, n) => `<span class="w" style="--n:${n}">${w}</span>`).join(' ');
  // 标题换行只落在歌词停顿的地方
  const zhTitle = i => zhWords(i).split(/(?<=<\/span>) /).map((p, _, all) => all.length > 1 ? `<span class="ph">${p}</span>` : p).join(' ');
  const idle = SONG.findIndex(l => IDLE_AT >= l[0] && IDLE_AT < l[1]);
  const lyr = cls => `<div class="lyr ${cls}" data-lyr aria-hidden="true"><ol style="--i:${idle}">${SONG.map((l, i) =>
    `<li class="${i === idle ? 'now' : `b${Math.min(Math.abs(i - idle) + (i < idle), 3)}`}" style="--k:${i}"><button type="button" tabindex="-1" data-seek="${l[0]}"><b>${zhWords(i)}</b><small>${esc(l[4])}</small></button></li>`).join('')}</ol></div>`;
  /* 一节的标题就是一句歌词，旁边的圆键从这一句开始放 */
  const seek = i => `<button class="ln__t" type="button" data-seek="${SONG[i][0]}" aria-label="${t(`从 ${clock(SONG[i][0])} 播放《星轨》`, `Play Startrail from ${clock(SONG[i][0])}`)}">${ic('i-play')}</button>`;
  const line = (id, i, ...lead) => `<header class="ln" data-line="${i}">
<div class="ln__h"><h2 id="${id}-t">${en ? enWords(i) : zhTitle(i)}</h2>&NoBreak;${seek(i)}</div>
${lead.map(p => `<p>${p}</p>`).join('\n')}
</header>`;

  /* ---------- 画面里的图形 ---------- */
  // 一条声波：竖条全画在一个 path 里，整条当成一张图来移动和压扁
  const bars = list => `<svg viewBox="0 0 ${list.length * 10} 200" preserveAspectRatio="none"><path d="${list.map((v, i) => `M${i * 10 + 5} ${100 - v * .97}V${100 + v * .97}`).join('')}"/></svg>`;
  // 一串采样点。raw 是原样，另一份是经过混音、重采样和音量之后的样子
  const stems = raw => {
    const y = SAMPLES.map(v => v * .86);
    const pts = raw ? y.map((v, i) => [i * 14 + 7, v]) : Array.from({ length: Math.ceil(y.length * .72) }, (_, i) => {
      const at = i / .72;
      const k = Math.floor(at);
      return [at * 14 + 7, (y[k] + ((y[k + 1] ?? y[k]) - y[k]) * (at - k)) * .52 + Math.sin(i * 2.3) * 5];
    });
    const n = v => +v.toFixed(1);
    return `<svg viewBox="0 0 ${y.length * 14} 200"><path class="stem" d="${pts.map(([x, v]) => `M${n(x)} 100V${n(100 - v)}`).join('')}"/><path class="dot" d="${pts.map(([x, v]) => `M${n(x)} ${n(100 - v)}h0`).join('')}"/></svg>`;
  };
  // 手机进度条上的高潮小丘，轮廓照应用里的画
  const hill = 'M0 6.6H26C36 6.6 37 4 46 3.4 56 2.6 58 6.4 70 6.6H92C98 6.6 99 5 106 5 113 5 114 6.6 120 6.6H160V9.4H120C114 9.4 113 11 106 11 99 11 98 9.4 92 9.4H70C58 9.6 56 13.4 46 12.6 37 12 36 9.4 26 9.4H0Z';
  const hills = `<div class="glass__bar"><span data-now2>${clock(IDLE_AT).padStart(5, '0')}</span><svg viewBox="0 0 160 16" aria-hidden="true"><defs><linearGradient id="hg"><stop offset=".12" stop-color="#e9e4f7"/><stop offset=".26" stop-color="#f0a5cf"/><stop offset=".38" stop-color="#b59cf2"/><stop offset=".52" stop-color="#c98a6a"/><stop offset=".66" stop-color="#9b8cc0"/></linearGradient><clipPath id="hc"><rect data-hclip width="${(160 * IDLE_AT / SONG_LENGTH).toFixed(1)}" height="16"/></clipPath></defs><path d="${hill}" fill="url(#hg)" opacity=".42"/><path d="${hill}" fill="url(#hg)" clip-path="url(#hc)"/></svg><span>${clock(SONG_LENGTH).padStart(5, '0')}</span></div>`;

  /* ---------- 进度条的波浪 ---------- */
  const wave = (from, to) => {
    let d = '';
    for (let x = from; x <= to; x += 3) d += `${d ? 'L' : 'M'}${x} ${(5 + Math.sin(x / 380 * Math.PI * 20) * 1.9).toFixed(1)}`;
    return d;
  };
  const progress = `<div class="pbar" aria-hidden="true"><svg viewBox="0 0 380 10" preserveAspectRatio="none"><defs><clipPath id="pc"><rect data-pclip width="${(380 * IDLE_AT / SONG_LENGTH).toFixed(1)}" height="10"/></clipPath></defs><path class="rest" d="${wave(0, 380)}"/><path clip-path="url(#pc)" d="${wave(0, 380)}"/></svg><div><span data-now>${clock(IDLE_AT)}</span><span>${clock(SONG_LENGTH)}</span></div></div>`;

  /* ---------- 下载 ---------- */
  const mb = n => `${(n / 1e6).toFixed(1)} MB`;
  const day = iso => {
    const d = new Date(new Date(iso).getTime() + 8 * 36e5);
    return en ? d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : `${d.getUTCFullYear()} 年 ${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`;
  };
  const A = data.android.latest;
  const D = data.desktop.latest;
  const pick = (rel, re) => rel.assets.find(x => re.test(x.name));
  const file = (rel, re, label, note, main) => {
    const x = pick(rel, re);
    return `<a href="${esc(x ? x.browser_download_url : rel.html_url)}"${main ? ' class="main"' : ''}><b>${label}</b><small>${note}${x ? ` · ${mb(x.size)}` : ''}</small></a>`;
  };
  const ver = r => r.tag_name.replace(/^NeriPlayer-/, '');
  // 每个系统一个主安装包。mac 两种处理器各一个，浏览器认得出 Intel 时由脚本换过去
  const url = (rel, re) => esc(pick(rel, re)?.browser_download_url || rel.html_url);
  const size = (rel, re) => { const x = pick(rel, re); return x ? mb(x.size) : ''; };
  const ARM = /aarch64.*\.dmg$/;
  const X64 = /x64.*\.dmg$/;
  const systems = [
    { k: 'android', icon: 'i-android', rel: A, label: t('下载安卓版', 'Download for Android'), main: [[/arm64-v8a\.apk$/]], note: t('需要 Android 9 以上，手机、平板和折叠屏都能装。', 'Needs Android 9 or newer. Phones, tablets and foldables all work.'), alt: t(`手机比较老、装不上的话，换 <a href="${url(A, /armeabi-v7a\.apk$/)}">32 位安装包</a>。`, `If it will not install on an older phone, use the <a href="${url(A, /armeabi-v7a\.apk$/)}">32-bit package</a>.`) },
    { k: 'win', icon: 'i-win', rel: D, label: t('下载 Windows 版', 'Download for Windows'), main: [[/x64-setup\.exe$/]], note: t('打开时如果弹出 SmartScreen 提示，点「更多信息」，再点「仍要运行」。安装包没有代码签名，所以会有这一步。', 'If SmartScreen appears, choose More info, then Run anyway. The installer is not code signed, which is why it asks.') },
    { k: 'mac', icon: 'i-apple', rel: D, label: t('下载 macOS 版', 'Download for macOS'), main: [[ARM, 'arm', t('Apple 芯片', 'Apple silicon')], [X64, 'x86', 'Intel']], note: t('第一次打开被拦时，到「系统设置 → 隐私与安全性」里点「仍要打开」。应用没有经过 Apple 公证，所以会有这一步。', 'If the first launch is blocked, go to System Settings, Privacy &amp; Security and choose Open Anyway. The app is not notarised by Apple, which is why it asks.'), alt: `<span data-cpu="arm">${t(`Mac 用的是 Intel 处理器，就下载 <a href="${url(D, X64)}">Intel 版</a>。`, `On a Mac with an Intel processor, get the <a href="${url(D, X64)}">Intel build</a>.`)}</span><span data-cpu="x86">${t(`Mac 用的是 Apple 芯片，就下载 <a href="${url(D, ARM)}">Apple 芯片版</a>。`, `On a Mac with Apple silicon, get the <a href="${url(D, ARM)}">Apple silicon build</a>.`)}</span>` },
    { k: 'linux', icon: 'i-linux', rel: D, label: t('下载 Linux 版', 'Download for Linux'), main: [[/AppImage/, '', 'AppImage']], note: t('解压后直接运行，需要 glibc 2.35 以上。光敏性癫痫提示：Linux 上的动态背景可能闪烁，默认关闭，请不要手动打开。', 'Unpack it and run. Needs glibc 2.35 or newer. Photosensitivity warning: the moving backdrop can flicker on Linux. It is off by default, so please leave it off.'), alt: t(`Debian、Ubuntu 可以装 <a href="${url(D, /\.deb$/)}">.deb</a>，Fedora、openSUSE 可以装 <a href="${url(D, /\.rpm$/)}">.rpm</a>。`, `There is a <a href="${url(D, /\.deb$/)}">.deb</a> for Debian and Ubuntu, and an <a href="${url(D, /\.rpm$/)}">.rpm</a> for Fedora and openSUSE.`) },
  ];
  const each = (x, make) => x.main.map(([re, cpu, note]) => make(url(x.rel, re), cpu ? ` data-cpu="${cpu}"` : '', [ver(x.rel), size(x.rel, re), note].filter(Boolean).join(' · '))).join('');
  const stars = (data.repository.stargazers_count / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  const total = data.android.stats.total + data.desktop.stats.total;
  const count = en ? `${Math.floor(total / 1000)}k` : `${(total / 1e4).toFixed(1)} 万`;

  // 手机换色的六步：颜色取自应用播放页的实际截图
  const hues = [
    { k: 'startrail', name: t('星轨', 'Startrail'), c: '#342d4d,#322b50 42%,#3e3756 74%,#352c4d', title: t('封面是什么颜色，<br>播放页就是什么颜色', 'The player takes its colours from the cover'), text: t('背景、按钮和进度条都从封面取色，切一首歌就换一种气氛。Android 13 以上的背景会流动，还会跟着声音的起伏变化。', 'Background, buttons and progress bar all come from the cover, so every song changes the mood. On Android 13 and newer the backdrop flows and moves with the music.') },
    { k: 'rain-radio', name: t('雨后电台', 'After-Rain Radio'), c: '#3c7872,#3b6f6a 42%,#3b6762 74%,#335d58', title: t('不想选歌，<br>就交给私人漫游', 'Let Roam choose for you'), text: t('选「默认」「熟悉」或「探索」，再从 42 个场景里挑一个，快放完时会自己补歌。心动模式换一种思路，顺着正在放的这首往下找。', 'Choose default, familiar or explore, then one of 42 scenes, and it adds songs before the queue runs out. Heartbeat mode works differently and follows on from the song you are playing.') },
    { k: 'cat-soda', name: t('猫与汽水', 'Cat & Soda'), c: '#5f7181,#5a7078 42%,#556c6f 74%,#4a5f63', title: t('把播放键放到桌面上', 'Playback on the home screen'), text: t('小组件有三种尺寸，每种都有标准款和全透明款，最小的那款只留一张清晰的封面和底部的播放键。长按应用图标也有快捷方式。', 'Widgets come in three sizes, each in a standard and a fully transparent version. The smallest is just a sharp cover with playback buttons along the bottom. Long-press the app icon for shortcuts.') },
    { k: 'daylight-route', name: t('白昼航线', 'Daylight Route'), c: '#3f88b5,#4480a6 42%,#477c9c 74%,#3d7190', title: t('上了车，接着放', 'Get in the car, keep listening'), text: t('支持 Android Auto，车机上能看封面、收藏、切换随机和循环。普通蓝牙车机不认识歌词，应用就借歌名那一栏把歌词显示出来。', 'Android Auto is supported, with covers, likes, shuffle and repeat on the car screen. Ordinary Bluetooth head units do not know about lyrics, so the app shows them in the title field.') },
    { k: 'paper-planets', name: 'Paper Planets', c: '#8f6a45,#886849 42%,#7b6a4e 74%,#716349', title: t('从手机投到音箱', 'From the phone to the speakers'), text: t('点一下输出设备，就能找到同一个 Wi-Fi 下的 DLNA 和 UPnP 音箱、电视，FLAC 会原样传过去。找不到时也可以手动填地址。', 'Tap the output device to find DLNA and UPnP speakers and TVs on the same Wi-Fi. FLAC is sent as is. If a device does not show up, enter its address.') },
    { k: 'goodnight-train', name: t('晚安，列车', 'Goodnight, Train'), c: '#5e5c60,#655f5a 42%,#6c655a 74%,#5e5850', title: t('睡前定个时', 'Set a timer before bed'), text: t('可以倒计时，也可以放完这首或放完歌单再停，到点了还能等最后一首放完。切歌有交叉淡入淡出，蓝牙耳机断开会自动暂停，不会突然外放。', 'Count down, or stop after this song or this playlist, and let the last song finish. Tracks crossfade, and playback pauses when Bluetooth headphones disconnect instead of jumping to the speaker.') },
  ];
  const NE = [t('网易云音乐', 'NetEase'), 'netease'];
  const BI = [t('哔哩哔哩', 'Bilibili'), 'bilibili'];
  const YT = ['YouTube Music', 'youtube'];
  const LO = [t('本地文件', 'Local file'), ''];
  const SV = [t('自建服务器', 'Your server'), ''];
  const belt = [['startrail', t('星轨', 'Startrail'), ...NE], ['seaside-signal', t('海边的信号', 'Seaside Signal'), ...BI], ['polaris', 'Polaris', ...LO], ['rain-radio', t('雨后电台', 'After-Rain Radio'), ...YT], ['low-orbit', 'Low Orbit', ...SV], ['cat-soda', t('猫与汽水', 'Cat & Soda'), ...NE], ['two-am', '02:00 AM', ...BI], ['daylight-route', t('白昼航线', 'Daylight Route'), ...LO], ['paper-planets', 'Paper Planets', ...YT], ['goodnight-train', t('晚安，列车', 'Goodnight, Train'), ...SV]];
  const views = [
    ['home', t('首页', 'Home'), t('常用歌单、最近播放和各平台的推荐放在一屏，侧栏可以收起来。', 'Your playlists, recent songs and recommendations on one screen, with a sidebar that folds away.')],
    ['explore', t('探索', 'Explore'), t('按平台分开搜，搜索记录可以清空，也可以干脆不记。', 'Search each platform separately. Clear the search history, or do not keep one.')],
    ['playlist', t('歌单', 'Playlist'), t('多选、拖动排序、右键菜单都有。默认单击播放，习惯双击的可以改。', 'Multi-select, drag to reorder and right-click menus. One click plays a song, or make it two.')],
    ['shortcuts', t('快捷键', 'Shortcuts'), t('应用内和全局的快捷键分开设，按一下就录进去，撞键了会提醒。', 'In-app and global shortcuts are separate. Press a key to record it, and conflicts are pointed out.')],
    ['dlyrics', t('桌面歌词', 'Desktop lyrics'), t('歌词浮在所有窗口上面，字体、渐变、描边和排版都在这一页改。', 'Lyrics float above every window. Font, gradient, outline and layout are all on this page.')],
  ];
  const index = [
    [t('播放', 'Playback'), [
      [t('所有来源共用一个队列', 'One queue for every source')], [t('淡入淡出、切歌交叉淡化', 'Fades and crossfade')], [t('倍速与音调分开调', 'Speed and pitch set separately')], [t('随机、循环、查看实际播放顺序', 'Shuffle, repeat and the real play order')], [t('长音频记住上次的位置', 'Long recordings resume where you left')], [t('睡眠定时器', 'Sleep timer')], [t('心动模式', 'Heartbeat mode')], [t('私人漫游，42 个场景', 'Roam with 42 scenes'), 'A'], [t('放不了时自动找替代音源', 'Finds another source when a song will not play')], [t('跳过视频片段', 'Skips video segments')], [t('沉浸模式', 'Immersive mode'), 'A'], [t('高潮点标记', 'High points on the progress bar'), 'A'], [t('卡拉 OK 人声分离', 'Karaoke vocal separation'), 'A'], [t('和其他应用同时出声', 'Play alongside other apps'), 'A'],
    ]],
    [t('歌词', 'Lyrics'), [
      [t('逐字、逐行歌词', 'Word-by-word and line lyrics')], [t('LRC、YRC、TTML', 'LRC, YRC and TTML')], [t('翻译和音译', 'Translation and romanisation')], [t('五个来源自动匹配', 'Automatic matching from five sources')], [t('手动匹配和编辑', 'Manual matching and editing')], [t('单曲与来源偏移', 'Offsets per song and per source')], [t('B 站 CC 字幕', 'Bilibili CC subtitles')], [t('歌词图片', 'Lyric pictures')], [t('悬浮窗、状态栏歌词', 'Floating and status bar lyrics'), 'A'], [t('SuperLyric、Lyricon', 'SuperLyric and Lyricon'), 'A'], [t('桌面歌词窗口', 'Desktop lyric window'), 'D'], [t('macOS 菜单栏歌词', 'Lyrics in the macOS menu bar'), 'D'],
    ]],
    [t('音质与音效', 'Sound'), [
      [t('USB 独占与比特完美', 'USB exclusive and bit-perfect'), 'A'], [t('WASAPI 独占', 'WASAPI exclusive'), 'D'], [t('32-bit 高解析输出', '32-bit high-resolution output'), 'A'], [t('DLNA、UPnP 投送', 'DLNA and UPnP casting'), 'A'], [t('10 段均衡器', 'Ten-band equaliser')], [t('参数均衡与 AutoEQ', 'Parametric EQ and AutoEQ')], [t('响度均衡、ReplayGain', 'Loudness matching and ReplayGain')], [t('29 个音效预设', '29 effect presets')], [t('预设分享码', 'Preset share codes')], [t('混响、声场与 3D 环绕', 'Reverb, width and 3D surround')], [t('虚拟低音、温暖度、清晰度', 'Virtual bass, warmth and clarity')], [t('压缩器与限幅器', 'Compressor and limiter')], [t('扬声器优化', 'Speaker optimisation')], [t('声道平衡', 'Channel balance')], [t('每个输出设备记一套', 'Settings per output device')],
    ]],
    [t('曲库与下载', 'Library and downloads'), [
      [t('文件夹扫描，自动更新', 'Folder scan with automatic updates')], [t('按歌手、专辑、文件夹浏览', 'Browse by artist, album or folder')], [t('批量匹配歌词和封面', 'Batch lyrics and covers'), 'A'], [t('编辑标签', 'Tag editing'), 'D'], [t('歌曲百科', 'Song details'), 'A'], [t('从剪贴板导入歌单', 'Playlist import from the clipboard'), 'A'], [t('导入前试听、换音源', 'Preview and swap before importing'), 'A'], [t('导入导出 M3U', 'M3U import and export'), 'D'], [t('1 到 8 首同时下载', 'One to eight downloads at once')], [t('断点续传', 'Resumable downloads'), 'A'], [t('自定目录和文件名', 'Your folder and file names')], [t('网易云云盘', 'NetEase cloud drive')], [t('Navidrome、OpenSubsonic', 'Navidrome and OpenSubsonic'), 'A'],
    ]],
    [t('同步与统计', 'Sync and statistics'), [
      [t('GitHub 或 WebDAV 同步', 'Sync through GitHub or WebDAV')], [t('歌单操作记录', 'Playlist activity'), 'A'], [t('撤销、重做、回退', 'Undo, redo and roll back'), 'A'], [t('多设备修改自动合并', 'Merges changes from several devices')], [t('网易云红心双向同步', 'Two-way NetEase likes'), 'A'], [t('歌曲、歌手、专辑排行', 'Top songs, artists and albums')], [t('收听时段与天数', 'Listening hours and days')], [t('情绪与曲风', 'Moods and genres')], [t('流量统计', 'Data usage'), 'A'], [t('加密导出全部设置', 'Encrypted export of every setting')], [t('MCP 查询统计', 'Statistics over MCP'), 'A'],
    ]],
    [t('外观', 'Appearance'), [
      [t('简洁与 Material You', 'Clean and Material You'), 'A'], [t('液态玻璃', 'Liquid glass'), 'A'], [t('深色模式', 'Dark mode')], [t('封面取色的流动背景', 'Flowing backdrop from the cover')], [t('自己的背景图', 'Your own background picture')], [t('界面缩放', 'Interface scale')], [t('平板和折叠屏布局', 'Tablet and foldable layouts'), 'A'], [t('三种小组件', 'Three widgets'), 'A'], [t('9 款图标，可自定义', 'Nine icons, or your own'), 'A'],
    ]],
    [t('车和桌面', 'Car and desktop'), [
      [t('Android Auto', 'Android Auto'), 'A'], [t('蓝牙车载歌词', 'Lyrics on Bluetooth head units'), 'A'], [t('系统媒体控件和媒体键', 'System media controls and keys')], [t('全局快捷键', 'Global shortcuts'), 'D'], [t('任务栏缩略图控制', 'Taskbar thumbnail controls'), 'D'], [t('托盘与轻量模式', 'Tray and light mode'), 'D'],
    ]],
    [t('一起听与评论', 'Together'), [
      [t('云端房间', 'Cloud rooms')], [t('局域网房间', 'LAN rooms')], [t('手机和电脑同一间', 'Phones and computers together')], [t('服务端可自建', 'Self-hosted server')], [t('网易云、B 站评论', 'NetEase and Bilibili comments')],
    ]],
    [t('用着放心', 'Peace of mind'), [
      [t('没有广告，GPL-3.0 开源', 'No ads, GPL-3.0')], [t('脱机模式', 'Offline mode'), 'A'], [t('崩溃后的安全模式', 'Safe mode after a crash'), 'A'], [t('应用内增量更新', 'Incremental in-app updates'), 'A'], [t('正式版、Nightly、CI 三个通道', 'Stable, Nightly and CI channels'), 'A'], [t('代理与 DoH', 'Proxy and DNS over HTTPS'), 'A'], [t('日志和崩溃报告可导出', 'Exportable logs and crash reports')],
    ]],
  ];
  /* 一节中间再起一段：大一号的小标题加说明 */
  const part = (title, ...ps) => `<header class="part"><h3>${title}</h3>${ps.map(x => `<p>${x}</p>`).join('')}</header>`;

  /* ---------- 歌单操作记录：四步，和手机截图一一对应 ---------- */
  const back = [
    { shot: 'hist-list', title: t('每改一步，都记着', 'Every change is on record'), text: t('新建、删除、加歌、删歌、排序、改名、导入，动了哪个歌单、哪几首、几点动的，都在这里。云同步带来的改动单独标出来，可以只看它们。', 'Creating, deleting, adding, removing, sorting, renaming, importing: which playlist, which songs and when. Changes that arrived through sync are marked, and you can filter for them.') },
    { shot: 'hist-open', title: t('找到改坏的那一步', 'Find where it went wrong'), text: t('点开一条，就能看到被移除的是哪三首。只想改回这一处，点「撤销」；后面几步也不要了，点「回退到这一步之前」。', 'Open an entry to see exactly which three songs were removed. Tap Undo to reverse just that one, or roll back to before it and drop everything that came after.') },
    { shot: 'hist-ask', title: t('会撤几步，先说清楚', 'It tells you first'), text: t('从最新的一步往回，依次撤销，一共几步写在确认框里。你点了确定，歌单才会动。', 'It works backwards from the newest change, and the dialog says how many steps that is. Nothing moves until you confirm.') },
    { shot: 'hist-done', title: t('撤错了，<br>还能再撤回来', 'Undo the undo'), text: t('歌单名变回来了，顺序变回来了，删掉的三首也回到了原来的位置。每一条都能「重做」，这次回退本身也能整个撤销。', 'The name is back, the order is back, and the three songs are back in their old places. Each step can be redone, and the rollback itself can be undone as a whole.') },
  ];
  // [封面, 改动后的位置（-1 是被删了）]，数组顺序就是回退之后的顺序
  const tiles = [['rain-radio', -1], ['cat-soda', -1], ['seaside-signal', 1], ['goodnight-train', 0], ['daylight-route', -1], ['paper-planets', 2], ['polaris', 3], ['two-am', 4], ['startrail', 5]];
  /* 三方合并：同一行封面，手机加了两首，电脑删了一首 */
  const merge = { base: ['seaside-signal', 'two-am', 'low-orbit', 'daylight-route', 'polaris'], plus: ['rain-radio', 'cat-soda'], gone: 'low-orbit' };
  /* 剪贴板导入：左边是复制来的文字，右边是匹配结果，手机截图是导入完成页；三处的歌单名要一致，App 里最多 10 个字 */
  const clip = [
    ['rain-radio', t('1. 雨后电台 - Paper Satellite', '1. After-Rain Radio - Paper Satellite'), t('雨后电台', 'After-Rain Radio'), 'Paper Satellite', t('网易云', 'NetEase')],
    ['cat-soda', t('2. 猫与汽水 - Soda Cat  03:06', '2. Cat & Soda - Soda Cat  03:06'), t('猫与汽水', 'Cat & Soda'), 'Soda Cat', t('网易云', 'NetEase')],
    ['seaside-signal', t('3. 海边的信号 - Glass Harbor.flac', '3. Seaside Signal - Glass Harbor.flac'), t('海边的信号', 'Seaside Signal'), 'Glass Harbor', t('B 站', 'Bilibili')],
    ['goodnight-train', t('4. 《晚安，列车》Neri Line', '4. Goodnight, Train - Neri Line'), t('晚安，列车', 'Goodnight, Train'), 'Neri Line', t('网易云', 'NetEase')],
    ['daylight-route', t('5. 白昼航线 - Sora Atlas', '5. Daylight Route - Sora Atlas'), t('白昼航线', 'Daylight Route'), 'Sora Atlas', t('待确认', 'To check')],
    ['startrail', t('6. 星轨 - Neri Line', '6. Startrail - Neri Line'), t('星轨', 'Startrail'), 'Neri Line', t('网易云', 'NetEase')],
  ];
  const cover = k => `<img src="${a(`assets/img/covers/${k}.jpg`)}" width="480" height="480" loading="lazy" decoding="async" alt="">`;

  /* ---------- 音效 ---------- */
  const START = PRESETS.find(x => x.id === 'electronic');
  const curve = path(response(START));
  const hz = f => f >= 1000 ? `${f / 1000}k` : String(Math.floor(f));
  const groups = [t('风格', 'Genre'), t('音色', 'Tone'), t('场景', 'Scene'), t('设备', 'Device')];

  const tag = text => `<span class="tag">${text}</span>`;
  const fact = (title, text, only) => `<div><h3>${title}${only ? tag(only) : ''}</h3><p>${text}</p></div>`;
  const onlyA = t('安卓端', 'Android');
  const onlyD = t('桌面端', 'Desktop');
  const link = (href, text) => `<a href="${href}">${text}</a>`;

  const title = t('NeriPlayer · 音理音理！手机和电脑上的多源音乐播放器', 'NeriPlayer: one music player for every source, on phone and desktop');
  const desc = t('NeriPlayer（音理音理！）把网易云音乐、哔哩哔哩、YouTube Music、自建音乐服务器和本地歌曲放进同一个播放器，支持逐字歌词、卡拉 OK、音效、一起听和自建同步。支持 Android、Windows、macOS 与 Linux，免费开源。', 'NeriPlayer plays NetEase Cloud Music, Bilibili, YouTube Music, your own music server and local files from one queue, with word-by-word lyrics, karaoke, audio effects, listening rooms and sync you host yourself. Free and open source for Android, Windows, macOS and Linux.');

  return `<!doctype html>
<html lang="${en ? 'en' : 'zh-CN'}" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#0c0c20">
<link rel="icon" href="${a('assets/img/favicon-32.png')}" sizes="32x32" type="image/png">
<link rel="icon" href="${a('assets/img/app-icon.png')}" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="${a('assets/img/apple-touch-icon.png')}">
<link rel="manifest" href="${root}site.webmanifest">
<link rel="alternate" hreflang="zh-CN" href="${en ? '../' : './'}">
<link rel="alternate" hreflang="en" href="${en ? './' : 'en/'}">
<link rel="alternate" hreflang="x-default" href="${en ? '../' : './'}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="NeriPlayer">
<meta property="og:title" content="${t('NeriPlayer · 音理音理！', 'NeriPlayer')}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="https://neri.kano.kim/assets/img/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="${a('assets/fonts/neri-display.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${a('assets/css/main.css')}">
<script>(function(d){var s;try{s=localStorage.getItem('np-theme')}catch(e){}if(s?s==='dark':matchMedia('(prefers-color-scheme:dark)').matches)d.setAttribute('data-theme','dark');var u=navigator.userAgent;d.setAttribute('data-os',/Android/.test(u)?'android':/iPhone|iPad/.test(u)?'ios':/Windows/.test(u)?'win':/Mac/.test(u)?navigator.maxTouchPoints>1?'ios':'mac':/Linux/.test(u)?'linux':'')})(document.documentElement)</script>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="i-play" viewBox="0 0 24 24"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.8l10.3-6.8c.6-.4.6-1.2 0-1.6L9.6 4.4c-.7-.5-1.6 0-1.6.8z"/></symbol>
<symbol id="i-pause" viewBox="0 0 24 24"><rect x="6" y="5" width="4.4" height="14" rx="1.4"/><rect x="13.6" y="5" width="4.4" height="14" rx="1.4"/></symbol>
<symbol id="i-github" viewBox="0 0 16 16"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z"/></symbol>
<symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
<symbol id="i-moon" viewBox="0 0 24 24"><path d="M20.3 14.6A8.6 8.6 0 0 1 9.4 3.7a.6.6 0 0 0-.8-.7 9.6 9.6 0 1 0 12.4 12.4.6.6 0 0 0-.7-.8z"/></symbol>
<symbol id="i-android" viewBox="0 0 24 24"><path d="M17.5 9.2 19.4 6a.5.5 0 1 0-.9-.5l-1.9 3.3a11.4 11.4 0 0 0-9.2 0L5.5 5.5a.5.5 0 1 0-.9.5l1.9 3.2A10.6 10.6 0 0 0 1 18h22a10.6 10.6 0 0 0-5.5-8.8zM7.3 14.9a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm9.4 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/></symbol>
<symbol id="i-win" viewBox="0 0 24 24"><path d="M3 5.6l7.4-1v7.1H3V5.6zm0 12.8l7.4 1.1v-7H3v5.9zm8.4 1.2L21 21v-8.4h-9.6v7zm0-15.2v7.3H21V3l-9.6 1.4z"/></symbol>
<symbol id="i-apple" viewBox="0 0 24 24"><path d="M16.37 12.7c-.02-2.26 1.85-3.35 1.93-3.4-1.05-1.54-2.69-1.75-3.27-1.77-1.39-.14-2.71.82-3.42.82-.7 0-1.79-.8-2.94-.78-1.51.02-2.91.88-3.69 2.24-1.57 2.73-.4 6.77 1.13 8.98.75 1.08 1.64 2.3 2.81 2.25 1.13-.04 1.55-.73 2.92-.73 1.36 0 1.75.73 2.94.71 1.21-.02 1.98-1.1 2.72-2.19.86-1.25 1.21-2.47 1.23-2.53-.03-.01-2.35-.9-2.36-3.6zM14.14 6.06c.62-.75 1.04-1.8.93-2.84-.9.04-1.98.6-2.62 1.35-.58.66-1.08 1.73-.95 2.75 1 .08 2.02-.51 2.64-1.26z"/></symbol>
<symbol id="i-linux" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2c-2.3 0-3.7 1.9-3.7 4.4 0 1.4.2 2.1-.7 3.4C6.4 11.5 4.8 13.8 4.8 16.4c0 1 .3 1.8.8 2.4-.7.4-1.7.9-1.7 1.7 0 1 1.6 1.3 3.3 1.5 1.2.1 2.1.6 3 .6.6 0 1.1-.3 1.8-.3s1.2.3 1.8.3c.9 0 1.8-.5 3-.6 1.7-.2 3.3-.5 3.3-1.5 0-.8-1-1.3-1.7-1.7.5-.6.8-1.4.8-2.4 0-2.6-1.6-4.9-2.8-6.6-.9-1.3-.7-2-.7-3.4C15.7 3.9 14.3 2 12 2zm0 8.3c-1.9 0-3.4 2.3-3.4 5.1 0 1.6.5 3 1.3 3.9h4.2c.8-.9 1.3-2.3 1.3-3.9 0-2.8-1.5-5.1-3.4-5.1zM10.6 5.6a.8 1 0 1 0 0 2 .8 1 0 0 0 0-2zm2.8 0a.8 1 0 1 0 0 2 .8 1 0 0 0 0-2zM12 8l-1.4.9 1.4.8 1.4-.8L12 8z"/></symbol>
</svg>
<a class="skip" href="#main">${t('跳到正文', 'Skip to content')}</a>

<header class="nav" id="nav" data-tone="night"><div class="wrap nav__in">
<a class="nav__brand" href="#top"><img src="${a('assets/img/app-icon.png')}" width="34" height="34" alt="">NeriPlayer</a>
<nav class="nav__links" aria-label="${t('页内导航', 'On this page')}">
<a href="#android">${t('手机', 'Phone')}</a><a href="#karaoke">${t('卡拉 OK', 'Karaoke')}</a><a href="#desktop">${t('桌面', 'Desktop')}</a><a href="#lyrics">${t('歌词', 'Lyrics')}</a><a href="#usb">${t('USB 独占', 'USB exclusive')}</a><a href="#sound">${t('音效', 'Sound')}</a><a href="#sync">${t('同步', 'Sync')}</a><a href="#all">${t('全部功能', 'Everything')}</a>
</nav>
<a class="nav__btn" href="${GH}" aria-label="${t('在 GitHub 上查看，', 'View on GitHub, ')}${stars} stars">${ic('i-github')}${stars}</a>
<a class="nav__btn" href="${en ? '../' : 'en/'}" lang="${en ? 'zh-CN' : 'en'}">${en ? '中文' : 'EN'}</a>
<button class="nav__btn" type="button" id="theme" aria-label="${t('切换深色或浅色', 'Switch between dark and light')}">${ic('i-sun', 'sun')}${ic('i-moon', 'moon')}</button>
<a class="nav__get" href="#download">${t('下载', 'Download')}</a>
</div></header>

<main id="main">
<section class="hero night" id="top" data-nav="night">
<i id="edge"></i>
<div class="skybox" aria-hidden="true"><div class="sky"><canvas data-sky="hero"></canvas></div></div>
<svg class="hero__ridge" viewBox="0 0 1440 270" preserveAspectRatio="none" aria-hidden="true"><path d="M0 270V150c70-14 120-58 196-60 92-2 128 46 214 40 104-8 168-104 290-104 96 0 138 62 220 70 88 8 132-36 212-30 86 6 130 62 214 66 38 2 66-8 94-16v154z"/></svg>
<div class="wrap hero__top">
<h1>${t('<span>各处的歌，</span><span>放进一个播放器</span>', '<span>Songs from everywhere,</span><span>one player</span>')}</h1>
<div class="hero__copy">
<p>${t('网易云音乐、哔哩哔哩、YouTube Music、自建音乐服务器和本地文件，共用一个播放队列。逐字歌词、卡拉 OK、USB 独占、音效和一起听都在里面，安卓、Windows、macOS、Linux 都能装。', 'NetEase Cloud Music, Bilibili, YouTube Music, your own music server and local files share a single queue. Word-by-word lyrics, karaoke, USB exclusive output, audio effects and listening rooms are all built in, on Android, Windows, macOS and Linux.')}</p>
<div class="cta">
${systems.map(x => each(x, (href, cpu) => `<a class="btn" data-for="${x.k}"${cpu} href="${href}">${ic(x.icon)}${x.label}</a>`)).join('\n')}
<a class="btn" data-for="any" href="#download">${t('选择系统下载', 'Choose your system')}</a>
<a class="btn btn--more" data-for="known" href="#download">${t('其他系统', 'Other systems')}</a>
</div>
<p class="hero__note">${t(`免费，GPL-3.0 开源，没有广告。已有 ${count}次下载。`, `Free, GPL-3.0, no ads. Downloaded ${count}+ times.`)}</p>
</div>
</div>
<div class="stage" data-player>
<div class="pin"><div class="stage__in">
<div class="stage__win"><div class="win">${img(`desk-npplate-light-${shot}`, [960, 1600, 2400], '(max-width:720px) 94vw, (max-width:1400px) 90vw, 1240px', t('NeriPlayer 桌面版播放页，正在播放《星轨》', 'The desktop player showing the song Startrail'), { eager: true })}${dots}${lyr('lyr--win')}${progress}
<button class="playbtn" type="button" data-toggle aria-label="${t('播放演示曲《星轨》', 'Play the demo song Startrail')}">${ic('i-play', 'ic-play')}${ic('i-pause', 'ic-pause')}</button></div></div>
${phone('albums', t('NeriPlayer 安卓版媒体库的专辑页', 'Albums in the Android library'), { sizes: '(max-width:720px) 40vw, 280px', eager: true })}
</div></div>
</div>
</section>

<section class="sec" id="android" aria-labelledby="android-t">
<div class="wrap">
${line('android', 0, t('<strong>安卓端</strong>是完全原生的应用，Android 9 以上的手机、平板和折叠屏都能装。在线的歌、自己服务器上的歌和存在手机里的歌，都用同一个播放页、同一个队列、同一套收藏。', 'The <strong>Android app</strong> is fully native and runs on phones, tablets and foldables with Android 9 or newer. Streaming songs, songs on your own server and files on the phone all use the same player, the same queue and the same favourites.'))}
</div>
<div class="hue track" data-nav="clear" data-scene="hue" data-steps="${hues.length}">
<div class="pin">
<div class="hue__bg" aria-hidden="true">${hues.map((h, i) => `<i data-k="${i}"${i ? '' : ' class="on"'} style="background:linear-gradient(${h.c})"></i>`).join('')}</div>
<div class="wrap hue__in">
<div class="hue__txt">${hues.map((h, i) => `<div data-k="${i}"${i ? '' : ' class="on"'}><h3>${h.title}</h3><p>${h.text}</p></div>`).join('')}</div>
<div class="hue__art">
<div class="sleeves" aria-hidden="true">${hues.map((h, i) => `<img data-k="${i}"${i ? '' : ' class="on"'} src="${a(`assets/img/covers/${h.k}.jpg`)}" width="480" height="480" loading="lazy" decoding="async" alt="">`).join('')}</div>
<div class="phone"><div class="swap">${hues.map((h, i) => img(`phone-np-${h.k}-${shot}`, [420, 840], '(max-width:720px) 60vw, 340px', t(`播放《${h.name}》时的播放页`, `The player showing ${h.name}`), { size: [1344, 2992], attr: `data-k="${i}"${i ? '' : ' class="on"'}` })).join('')}</div></div>
</div>
<div class="pick" role="group" aria-label="${t('选一张封面', 'Pick a cover')}">${hues.map((h, i) => `<button type="button" data-go="${i}" aria-pressed="${!i}"><img src="${a(`assets/img/covers/${h.k}.jpg`)}" width="480" height="480" loading="lazy" decoding="async" alt="${esc(h.name)}"></button>`).join('')}</div>
</div>
</div>
</div>
<div class="wrap">
${part(t('平板和折叠屏，<br>有自己的摆法', 'A layout of its own<br>for bigger screens'), t('横屏时左边是封面和控件，右边固定放完整歌词。手机横过来也能左右切换封面和歌词，窗口大小变了，布局会跟着换。', 'In landscape the cover and controls sit on the left and the full lyrics stay on the right. Phones can switch between cover and lyrics when turned sideways, and the layout follows the window size.'), t('折叠屏半折立在桌上时，封面停在折痕上方，歌名和控件紧跟在下面，没有一个按钮压在折痕上。', 'Stand a foldable half open on a table and the cover stays above the crease, with the title and controls right below it. No button sits on the fold.'))}
</div>
<div class="fold"><div class="fold__dev">${['l', 'r'].map(x => `<div class="fold__${x}"${x === 'r' ? ' aria-hidden="true"' : ''}>${img(`tablet-np-${shot}`, [960, 1600, 2400], '(max-width:1400px) 92vw, 1240px', x === 'r' ? '' : t('平板上的播放页，左边是封面和控件，右边是完整歌词', 'The player on a tablet, with cover and controls on the left and full lyrics on the right'), { size: [2560, 1600] })}</div>`).join('')}</div></div>

<div class="wrap">
${part(t('两套界面，<br>想换就换', 'Two looks,<br>one switch'), t('同一个应用，装着两套完整的设计。换的是整套配色、圆角、控件和层次，两套的功能都一样，不用重新学。', 'One app carries two complete designs. Colours, corners, controls and depth all change. The features are the same in both, so there is nothing to relearn.'), t('两套都有浅色和深色，可以跟着系统自动切换。', 'Both come in light and dark, and can follow the system.'))}
</div>
<div class="looks track"><div class="pin">
${[['clean', t('简洁', 'Clean'), t('中性的底色，连续曲率的圆角。<br>底栏和迷你播放器是一层会透光的液态玻璃。', 'Neutral backgrounds and continuous corners.<br>The bottom bar and mini player are liquid glass.')], ['mat', 'Material You', t('颜色跟着壁纸或封面走。<br>层次和形状照 Material 3 的来。', 'Colours follow your wallpaper or the cover.<br>Depth and shapes come from Material 3.')]].map(([k, n, d]) => `<div class="look look--${k}"><div class="look__in"><div class="look__name"><b>${n}</b><p>${d}</p></div><div class="look__row">${[['list', t('歌单', 'playlist')], ['albums', t('专辑', 'albums')], ['set', t('设置', 'settings')]].map(([s2, w]) => `<div class="phone">${duo(`th-${k}-${s2}`, '(max-width:720px) 62vw, 300px', t(`${n}风格的${w}页面`, `The ${w} screen in ${n}`))}</div>`).join('')}</div></div></div>`).join('\n')}
</div></div>

<div class="wrap">
<div class="facts facts--four">
${fact(t('沉浸模式', 'Immersive mode'), t('封面撑满整个宽度，歌名靠左放大，其余的都退到后面。在播放页长按播放键，就能随时进出。', 'The cover fills the width, the title moves left and grows, and everything else steps back. Long-press the play button to switch.'))}
${fact(t('颜色还能自己调', 'Tune the colours'), t('不想跟着封面走，就自己选主题色。低饱和、鲜明、单色、忠实取色，同一个颜色也有好几种配法。', 'Prefer your own accent? Pick one, then choose how it is used: neutral, vibrant, monochrome, true to the source and more.'))}
${fact(t('大小和背景都能改', 'Scale and background'), t('界面能从 0.6 倍缩放到 1.2 倍，车机上可以放到 1.5 倍。自己的背景图、歌词字号分开调。', 'Scale the interface from 0.6x to 1.2x, or up to 1.5x in a car. Your own background picture and lyric size are separate settings.'))}
${fact(t('放歌时不怕被划掉', 'Keeps playing'), t('切到别的应用，或者从最近任务里划掉，音乐都由前台服务接着放。系统管得严的话，还可以开一个看不见的 1 像素悬浮窗保活。', 'Switch apps or swipe it away and a foreground service keeps the music going. On strict systems you can also turn on an invisible one-pixel window to keep it alive.'))}
</div>
${part(t('图标也能换', 'Change the icon too'), t('内置 9 款，不够的话用自己的图片。', 'Nine are built in, or use a picture of your own.')).replace('"part"', '"part part--mid"')}
<ul class="icons" aria-label="${t('内置的 9 款应用图标', 'The nine built-in app icons')}">
${[['', t('经典', 'Classic')], ['sakura', t('樱', 'Sakura')], ['minimal', t('极简', 'Minimal')], ['wave', t('律动', 'Rhythm')], ['ribbon', t('丝结', 'Ribbon')], ['gold', t('黑金', 'Gold')], ['vinyl', t('黑胶', 'Vinyl')], ['cassette', t('磁带', 'Cassette')], ['ink', t('远山', 'Hills')]].map(([k, n], i) => `<li style="--n:${i - 4}"><img src="${a(k ? `assets/img/icons/${k}.svg` : 'assets/img/app-icon.png')}" width="96" height="96" loading="lazy" alt="">${n}</li>`).join('')}
</ul>
</div>
</section>

<section class="sec" id="karaoke" aria-labelledby="karaoke-t">
<div class="wrap">
${line('karaoke', 1, t('<strong>卡拉 OK</strong> 是这次更新最大的一块。在播放页点一下麦克风，手机就把这首歌拆成人声和伴奏，两边的音量各调各的。想唱就把人声关掉，想扒谱就只留人声。', '<strong>Karaoke</strong> is the biggest addition in the latest release. Tap the microphone in the player and your phone splits the song into vocals and backing, each with its own volume. Turn the vocals off to sing, or keep only the vocals to learn a part.'), t('整个过程都在手机上算，一边播一边处理，不用等整首分完，音频也不会上传到任何地方。', 'It all runs on the phone while the song plays, so you do not wait for the whole track, and no audio is uploaded anywhere.'))}
</div>
<div class="split track">
<div class="pin">
<div class="lane lane--v" aria-hidden="true">${bars(VOICE)}</div>
<div class="lane lane--b" aria-hidden="true">${bars(BACKING)}</div>
<div class="split__tag split__tag--v" aria-hidden="true">${t('人声', 'Vocals')}</div>
<div class="split__tag split__tag--b" aria-hidden="true">${t('伴奏', 'Backing')}</div>
${phone('karaoke', t('卡拉 OK 面板：人声 0%，伴奏 100%', 'The karaoke panel with vocals at 0% and backing at 100%'))}
</div>
</div>
<div class="wrap">
<div class="two two--top">
<div class="scroll"><table><caption class="vh">${t('两种分离模型', 'The two separation models')}</caption>
<thead><tr><th scope="col">${t('模型', 'Model')}</th><th scope="col">${t('下载大小', 'Download')}</th><th scope="col">${t('适合', 'Good for')}</th></tr></thead>
<tbody><tr><th scope="row">${t('标准', 'Standard')}</th><td>${t('约 30 MB', 'About 30 MB')}</td><td>${t('大多数手机，速度快，占用低', 'Most phones. Fast and light')}</td></tr>
<tr><th scope="row">${t('极致', 'Ultra')}</th><td>${t('约 110 MB', 'About 110 MB')}</td><td>${t('内存 12 GB 以上的旗舰机，人声去得更干净', 'Flagships with 12 GB of memory or more. Cleaner separation')}</td></tr></tbody></table></div>
<div class="stack">
<div><h3>${t('四种唱法，点一下就切', 'Four ways to listen')}</h3><p>${t('纯伴奏、跟唱、只听人声、原曲。拖动两条音量也行，比如人声留一成，给自己垫个底。', 'Backing only, sing along, vocals only, or the original. Or drag the two sliders yourself, for example keeping a tenth of the vocals as a guide.')}</p></div>
<div><h3>${t('可以交给 NPU 算', 'It can run on the NPU')}</h3><p>${t('骁龙 8 Gen 2、8 Gen 3、8 Elite 和 8 Elite Gen 5 能用 NPU 分离，比 CPU 省电。NPU 用不了时自动换回 CPU，手机发热或电量低时会换到更轻的档位。', 'Snapdragon 8 Gen 2, 8 Gen 3, 8 Elite and 8 Elite Gen 5 can separate on the NPU, which uses less power than the CPU. If the NPU is unavailable it falls back to the CPU, and it steps down when the phone gets hot or low on battery.')}</p></div>
</div>
</div>
<div class="facts">
${fact(t('下载一次，离线也能唱', 'Download once, sing offline'), t('模型和运行库单独下载，不占安装包。分过的歌留在缓存里，重播不用再算一遍。', 'The model is a separate download, so the app stays small. Finished songs stay in the cache and are not computed twice.'))}
${fact(t('性能自己也能调', 'Tune it yourself'), t('默认按机型挑档位。线程数、重叠、预读和占用上限都开放出来，边唱边打游戏也能让出一部分处理器。', 'By default the app picks settings for your phone. Threads, overlap, read-ahead and the usage limit are all open to you, so it can leave room for a game.'))}
${fact(t('先说清楚的地方', 'What to expect'), t('需要 arm64 处理器和约 3 GB 以上内存，支持 44.1 到 192 kHz 的单声道和立体声。伴奏里偶尔会留一点人声，效果因歌而异。', 'You need an arm64 phone with about 3 GB of memory or more, and mono or stereo songs from 44.1 to 192 kHz. A little of the voice can remain in the backing, depending on the song.'))}
</div>
<div class="hill">
<figure class="hill__img">${img('strip-hill', [840, 1260], '(max-width:1000px) 90vw, 720px', t('进度条上鼓起的彩色小丘，标出歌曲的高潮', 'Coloured hills on the progress bar mark the high points of the song'), { size: [1344, 280] })}</figure>
<div><h3>${t('进度条鼓起来的地方，就是高潮', 'The hills on the progress bar are the high points')}</h3><p>${t('最高的那座是主高潮，矮一些的是其他几处，颜色和轮廓随这首歌的情绪变。点一下就从那段的开头放。同一次分析还会认出情绪、曲风和 BPM，累计到播放统计里。', 'The tallest one is the main chorus and the smaller ones are the other peaks, with colours and shapes that follow the mood of the song. Tap one to start there. The same analysis recognises mood, genre and BPM, and adds them to your listening statistics.')}</p></div>
</div>
</div>
</section>

<section class="sec" id="sources" aria-labelledby="sources-t">
<div class="wrap">
${line('sources', 3, t('<strong>所有来源排进同一个队列。</strong>一首网易云接一首 B 站，再接一首自己服务器上的，再接一首手机里的 FLAC，中间不用换应用，收藏和歌单也不用分开管。', '<strong>Every source plays from one queue.</strong> A NetEase track, then a Bilibili one, then a song from your own server, then a FLAC on the phone, without changing apps or keeping separate playlists.'), t('网易云放不了的歌，先降音质再试；还不行，可以按歌名、歌手和时长去哔哩哔哩找同一首接着放。队列里记的还是原来那首。', 'When a NetEase song will not play, the app tries a lower quality first. If that fails too, it can look for the same song on Bilibili by title, artist and length, and the queue still remembers the original.'))}
</div>
<div class="belt" aria-hidden="true"><ul>${belt.map(([k, n, s, i]) => `<li><img src="${a(`assets/img/covers/${k}.jpg`)}" width="480" height="480" loading="lazy" decoding="async" alt=""><b>${n}</b><span>${i ? `<img src="${a(`assets/img/sources/${i}.svg`)}" width="16" height="16" alt="">` : ''}${s}</span></li>`).join('')}</ul></div>
<div class="wrap">
<div class="scroll"><table class="src"><caption class="vh">${t('两端支持的来源', 'Sources supported on each platform')}</caption>
<thead><tr><th scope="col">${t('来源', 'Source')}</th><th scope="col">${t('安卓端', 'Android')}</th><th scope="col">${t('桌面端', 'Desktop')}</th></tr></thead><tbody>
${[
    ['netease', t('网易云音乐', 'NetEase Cloud Music'), t('搜索、每日推荐、雷达歌单、私人漫游、心动模式、云盘、专辑、歌手、下载、评论，红心可以双向同步', 'Search, daily picks, radar playlists, Roam, Heartbeat mode, cloud drive, albums, artists, downloads, comments and two-way like sync'), t('搜索、推荐、心动模式、云盘、专辑、歌手、下载、评论', 'Search, recommendations, Heartbeat mode, cloud drive, albums, artists, downloads and comments')],
    ['bilibili', t('哔哩哔哩', 'Bilibili'), t('视频搜索、收藏夹、稍后再看、合集、分 P、音乐热门榜，CC 字幕当歌词，下载，评论', 'Video search, favourites, Watch Later, collections, multi-part videos, music charts, CC subtitles as lyrics, downloads and comments'), t('同样支持，跳过区间可以自己编辑', 'The same, with skip ranges you can edit')],
    ['youtube', 'YouTube Music', t('不登录也能搜歌和播放公开内容，登录后有推荐和个人歌单，内容语言和地区单独选', 'Search and play public music without signing in. Sign in for recommendations and your playlists, with separate content language and region'), t('登录、首页、搜索、歌单、歌手、下载和歌词', 'Sign-in, home, search, playlists, artists, downloads and lyrics')],
    ['', t('自建音乐服务器', 'Your music server'), t('Navidrome 和 OpenSubsonic，能跨服务器搜索，按原文件离线下载（预览）', 'Navidrome and OpenSubsonic, with search across servers and offline downloads of the original files (preview)'), t('暂不支持', 'Not yet')],
    ['', t('本地音频', 'Local files'), t('按歌手、专辑和文件夹浏览，文件有增删改会自动更新', 'Browse by artist, album or folder. Added, changed and deleted files are picked up automatically'), t('多文件夹曲库，支持导入导出 M3U', 'A library of several folders, with M3U import and export')],
    ['', t('QQ 音乐', 'QQ Music'), t('用来补歌词和歌曲信息', 'Used for lyrics and song details'), t('搜索、播放和下载，限游客能听的内容', 'Search, playback and downloads, limited to what guests can access')],
  ].map(([i, n, x, y]) => `<tr><th scope="row">${i ? `<img src="${a(`assets/img/sources/${i}.svg`)}" width="22" height="22" alt="">` : ''}${n}</th><td data-on="${t('安卓端', 'Android')}">${x}</td><td data-on="${t('桌面端', 'Desktop')}">${y}</td></tr>`).join('\n')}
</tbody></table></div>
<div class="facts">
${fact(t('分享链接直接认', 'Paste a link, get the song'), t('把带标题或短链的分享文案整段粘进搜索框，就能认出网易云、B 站和 YouTube Music 的内容，不用自己抠链接。', 'Paste the whole share text into search, short link and all, and the app recognises NetEase, Bilibili and YouTube Music content.'))}
${fact(t('音质各选各的', 'Quality per source'), t('网易云、B 站和 YouTube Music 分开设音质，用流量时还能自动换成更省的一档。', 'Set quality separately for NetEase, Bilibili and YouTube Music, and switch to a lighter one on mobile data.'), onlyA)}
${fact(t('不想听的就别再来', 'Never again'), t('心动模式里可以把歌或歌手加进「不喜欢」，按次数、按日期或永久屏蔽，名单会跟着同步。', 'In Heartbeat mode, block a song or an artist for a number of plays, until a date, or for good. The list syncs with everything else.'))}
${fact(t('跳过视频里的片头和广告', 'Skip intros and sponsors'), t('B 站的歌可以用 SponsorBlock 自动跳过，也能自己标区间，想跳哪段跳哪段。默认关闭。', 'Bilibili tracks can skip segments with SponsorBlock, or with ranges you mark yourself. Off by default.'))}
${fact(t('评论也在', 'Comments included'), t('网易云和 B 站的评论能按热门、最新排序，看楼中楼，登录后可以点赞、发评和回复。', 'Read NetEase and Bilibili comments by popular or newest, open replies, and like, post or answer once signed in.'))}
${fact(t('认识一首歌', 'Get to know a song'), t('歌曲百科里有曲风、语种、BPM、创作团队、相似歌曲和相关歌单。', 'The song page lists genre, language, BPM, credits, similar songs and related playlists.'), onlyA)}
</div>

${part(t('别处的歌单，<br>复制一下就搬过来', 'Copy a playlist,<br>bring it along') + tag(onlyA), t('换播放器最麻烦的是歌单。现在不用一首一首重新搜：把歌单链接，或者一份歌名列表复制下来，在媒体库点「从剪贴板导入歌单」就行。', 'Playlists are the hard part of changing players. There is no need to search for every song again. Copy a playlist link or a list of song names, then tap Import playlist from clipboard in the library.'), t('每首歌先去网易云找，没有合适的再去 B 站找。全部找完会先列给你看，确认之后才建歌单。', 'Each song is looked up on NetEase first, then on Bilibili if nothing fits. You see the whole list before any playlist is created.'))}
<div class="clip">
<ul role="img" aria-label="${t('示意图：复制来的歌名列表，每一行都变成歌单里的一首歌', 'Illustration: each line of a copied list becomes a song in the playlist')}">
<li style="--n:0"><code>${t('周末开车听', 'Road songs')}</code><i></i><p><b>${t('周末开车听', 'Road songs')}</b><small>${t('首行作为歌单名称', 'First line becomes the name')}</small></p></li>
${clip.map(([k, raw, name, by, from], i) => `<li style="--n:${i + 1}"><code>${esc(raw)}</code><i></i><p>${cover(k)}<span><b>${esc(name)}</b><small>${by}</small></span><em${i === 4 ? ' class="ask"' : ''}>${from}</em></p></li>`).join('\n')}
</ul>
<div class="phone">${duo('done', '(max-width:720px) 60vw, 320px', t('安卓版的导入完成页：新建了歌单「周末开车听」，导入 9 首歌，网易云 6 首、B 站 3 首，其中 3 首补上了歌词', 'The import complete screen on Android: a new playlist called Road songs with nine songs, six from NetEase and three from Bilibili, three of them with lyrics added'))}</div>
</div>
<div class="facts">
${fact(t('五个平台的歌单链接', 'Links from five platforms'), t('网易云的歌单和专辑，QQ 音乐、酷狗、酷我的歌单，还有 B 站收藏夹，公开的都能认。分享文案整段粘进来就行，短链接和酷狗码也可以。', 'NetEase playlists and albums, QQ Music, KuGou and Kuwo playlists, and Bilibili favourites, as long as they are public. Paste the whole share text, short links included.'))}
${fact(t('歌名列表随便怎么写', 'Any kind of list'), t('一行一首就好。序号、时长、文件后缀会自动去掉，歌名在前还是歌手在前也会自己判断，判断错了可以手动改。', 'One song per line is enough. Numbers, lengths and file extensions are removed, and it works out whether title or artist comes first. You can correct it by hand.'))}
${fact(t('导出的歌单也能用', 'Exported lists work too'), t('CSV 表格、M3U、JSON 和 LX Music 导出的歌单，把内容复制进来就能识别。一次最多 2000 首，重复的自动去掉。', 'Copy in the contents of a CSV table, an M3U, a JSON file or an LX Music export. Up to 2000 songs at a time, with duplicates removed.'))}
${fact(t('拿不准的先问你', 'It asks when unsure'), t('没把握的歌归到「待确认」。每首都能先试听，不对就点开换一个版本，也可以不要这首。', 'Uncertain matches are grouped under To check. Preview any song, pick another version, or leave it out.'))}
${fact(t('B 站的歌也有封面和歌词', 'Covers and lyrics for Bilibili'), t('从 B 站找来的歌，会尽量换上专辑封面，再配上歌词。歌词和视频时长对不上的就不加。', 'Songs found on Bilibili get an album cover and lyrics where possible. Lyrics that do not fit the length of the video are left out.'))}
${fact(t('分几次导也不会重', 'Import in several goes'), t('填一个已有的歌单名，新歌会接着加进去，歌单里已经有的不会再加一遍。', 'Enter the name of an existing playlist and new songs are added to it. Songs already there are skipped.'))}
</div>
</div>
</div>
</section>

<section class="sec" id="desktop" aria-labelledby="desktop-t">
<div class="wrap">
${line('desktop', 4, t('<strong>桌面端</strong>照着键盘和鼠标重新做了一套，支持 Windows、macOS 和 Linux。歌单、历史和统计能从手机同步过来，手机上听到一半的长音频，坐到电脑前接着放。', 'The <strong>desktop app</strong> was designed for keyboard and mouse on Windows, macOS and Linux. Playlists, history and statistics sync over from your phone, and a long recording you left halfway picks up where it stopped.'), t('音频由 Rust 直接解码输出，界面只管显示，拖窗口、翻歌单都不会影响声音。目前仍是预览版，功能一直在跟安卓端对齐。', 'Audio is decoded and played by Rust, separate from the interface, so moving windows or scrolling lists never touches the sound. It is still a preview and keeps catching up with Android.'))}
</div>
<div class="views track" data-scene="views" data-steps="${views.length}" data-tabs>
<div class="pin"><div class="views__in">
<div class="tabs" role="tablist" aria-label="${t('桌面端界面', 'Desktop screens')}">${views.map(([k, n], i) => `<button type="button" role="tab" id="tab-${k}" aria-controls="view-${k}" aria-selected="${!i}" data-go="${i}"${i ? ' tabindex="-1"' : ''}>${n}</button>`).join('')}</div>
<div class="view">${views.map(([k, n], i) => `<div class="win${i ? '' : ' on'}" data-k="${i}" role="tabpanel" id="view-${k}" aria-labelledby="tab-${k}">${desk(k, t(`桌面版的${n}页面`, `The ${n} screen on desktop`))}${dots}</div>`).join('')}</div>
<div class="views__cap">${views.map(([, , c], i) => `<p data-k="${i}"${i ? '' : ' class="on"'}>${c}</p>`).join('')}</div>
</div></div>
</div>
<div class="wrap">
<div class="facts facts--os">
${fact('Windows', t('WASAPI 独占输出绕开系统混音，采样率跟着歌走，设备不支持就退回共享模式。任务栏缩略图上能直接切歌，鼠标侧键也能绑成快捷键。', 'WASAPI exclusive output bypasses the system mixer and follows the sample rate of the song, with shared mode as a fallback. The taskbar thumbnail has playback buttons, and extra mouse buttons can be shortcuts.'))}
${fact('macOS', t('Apple 芯片和 Intel 都有安装包。歌词可以放进菜单栏，封面大图支持触控板捏合缩放。', 'Builds for Apple silicon and Intel. Lyrics can live in the menu bar, and the full-size cover supports pinch to zoom.'))}
${fact('Linux', t('提供 deb、rpm 和 AppImage，可以解除 60 fps 上限。这一版仍在测试，渲染比另外两个系统慢。', 'Available as deb, rpm and AppImage, with an option to lift the 60 fps cap. This version is still being tested and renders more slowly.'))}
${fact(t('关掉窗口接着放', 'Close the window, keep the music'), t('可以收进托盘继续播。打开「轻量模式」后会把界面占的内存也放掉，再打开时回到原来的页面。', 'It can stay in the tray and keep playing. Light mode also frees the memory used by the interface, and reopening takes you back to the same page.'))}
${fact(t('曲库自己会更新', 'A library that updates itself'), t('加几个文件夹，之后新增和改动会自动扫进来。标题、歌手、专辑标签能直接改，移出曲库不会删文件。', 'Add a few folders and later changes are scanned in automatically. Edit title, artist and album tags in place. Removing a folder never deletes the files.'))}
${fact(t('四种界面语言', 'Four languages'), t('简体中文、繁体中文、English 和日本語，深色、浅色和背景图也都能换。', 'English, Simplified and Traditional Chinese, and Japanese, with light and dark themes and your own background.'))}
</div>
<ul class="keys" aria-label="${t('默认快捷键', 'Default shortcuts')}">
${[['Space', t('播放 / 暂停', 'Play or pause')], ['Ctrl|→', t('下一首', 'Next')], ['Ctrl|P', t('展开播放页', 'Open player')], ['Ctrl|F', t('搜索', 'Search')], ['L', t('喜欢', 'Like')], ['D', t('桌面歌词', 'Desktop lyrics')], ['S', t('随机', 'Shuffle')], ['M', t('静音', 'Mute')]].map(([k, n]) => `<li>${k.split('|').map(x => `<kbd${x === 'Ctrl' ? ' data-mod' : ''}>${x}</kbd>`).join('')} ${n}</li>`).join('')}
</ul>
</div>
</section>

<section class="sing night" id="lyrics" data-nav="night" aria-labelledby="lyrics-t">
<div class="wrap">
${line('lyrics', 5, t('<strong>逐字歌词</strong>唱到哪个字，光就走到哪个字，唱过的字会轻轻浮起来。支持 LRC、YRC 和 TTML，翻译和音译可以一起显示，平板和桌面端会把整页歌词固定在封面旁边。', 'With <strong>word-by-word lyrics</strong> the light moves with the voice, and each sung word lifts slightly. LRC, YRC and TTML are supported, with translation and romanisation alongside, and tablets and desktops keep the whole page of lyrics next to the cover.'))}
</div>
<div class="song track" data-scene="song" data-player>
<div class="pin"><div class="wrap song__in">
<div class="song__web">
<div class="big" id="big">${lyr('lyr--big')}</div>
<div class="sw"><button type="button" data-toggle>${ic('i-play', 'ic-play')}${ic('i-pause', 'ic-pause')}<span data-toggle-label>${t('播放《星轨》', 'Play Startrail')}</span></button><button type="button" id="tr" aria-pressed="true">${t('显示翻译', 'Show translation')}</button></div>
</div>
<div class="phone"><div class="glass">${img(`phone-lyrplate-${shot}`, [420, 840], '(max-width:720px) 60vw, 340px', t('安卓版的全屏歌词页', 'The full-screen lyrics page on Android'), { size: [1344, 2992] })}${lyr('lyr--phone')}${hills}
<button class="glass__play" type="button" data-toggle aria-label="${t('播放或暂停《星轨》', 'Play or pause Startrail')}">${ic('i-play', 'ic-play')}${ic('i-pause', 'ic-pause')}</button></div></div>
</div></div>
</div>
<div class="wrap">
<div class="facts">
${fact(t('自动找，也能自己挑', 'Found for you, or by you'), t('从网易云、酷狗、QQ 音乐、LRCLIB 和 AMLL 里匹配，顺序能按喜好排。对不上就手动换一份，改字也行。', 'Matches come from NetEase, KuGou, QQ Music, LRCLIB and AMLL, in the order you prefer. If one is wrong, pick another or edit the words.'))}
${fact(t('早了晚了都能调', 'Nudge the timing'), t('可以给单首歌调偏移，也可以给某个来源统一调。点任意一句，就从那一句开始放。', 'Shift the timing for one song or for a whole source. Tap any line to play from there.'))}
${fact(t('B 站的字幕也能当歌词', 'Subtitles as lyrics'), t('视频带 CC 字幕的话可以直接拿来用，能选语言轨道，没有人工字幕就退到自动生成的。', 'If a Bilibili video has CC subtitles they become the lyrics. Choose the language track, or fall back to the automatic one.'))}
${fact(t('离开播放页也看得到', 'Lyrics outside the player'), t('悬浮窗、状态栏、SuperLyric、Lyricon、蓝牙和车机都能显示歌词。ColorOS 的锁屏岛也有实验支持，需要 Root 或 Shizuku。', 'Float them over other apps, or send them to the status bar, SuperLyric, Lyricon, Bluetooth and the car. There is experimental support for the ColorOS lock screen island, with root or Shizuku.'), onlyA)}
${fact(t('桌面上单独一个歌词窗口', 'A lyric window of its own'), t('一行、两行、三行，渐变、描边、阴影和透明度都能改，位置会记住。锁定之后，鼠标能直接点到后面的窗口。', 'One, two or three lines, with gradients, outline, shadow and opacity. It remembers its place, and once locked the mouse clicks through it.'), onlyD)}
${fact(t('挑几句做成图', 'Turn lines into a picture'), t('选中喜欢的几行，就能生成一张带封面的歌词图，保存或直接分享。图在本机画，不上传。', 'Select a few lines and get a picture with the cover, ready to save or share. It is drawn on your device and never uploaded.'))}
</div>
</div>
</section>

<section class="usb" id="usb" data-nav="paper" aria-labelledby="usb-t">
<div class="wrap">
${line('usb', 7, t('<strong>USB 独占</strong>是给外接解码器的人做的。平时手机放歌，声音要先交给系统混音，和通知音、别的应用混在一起，可能被换一次采样率、乘一次音量，再送出去。', '<strong>USB exclusive</strong> is for people with an external DAC. Normally a phone hands its sound to the system mixer, where it is blended with notifications and other apps, may be resampled, gets multiplied by the volume, and only then goes out.'), t('打开独占后，NeriPlayer 用自己的 USB 传输引擎接管解码器，播放器解出来的 PCM 直接写进它的音频端点，别的应用插不进来，中间也不再有系统混音。', 'With exclusive mode on, NeriPlayer takes over the DAC with its own USB transport engine and writes the decoded PCM straight to its audio endpoint. No other app can cut in, and the system mixer is no longer in between.'))}
</div>
<div class="wire track"><div class="pin" aria-hidden="true">
<div class="lead lead--sys">
<b class="lead__t">${t('系统输出', 'System output')}</b>
<div class="lead__in">${stems(1)}</div>
<ul class="gate"><li>${t('混音', 'Mix')}</li><li>${t('重采样', 'Resample')}</li><li>${t('软件音量', 'Volume')}</li></ul>
<div class="lead__out">${stems(0)}</div>
</div>
<div class="lead lead--usb">
<b class="lead__t">${t('USB 独占', 'USB exclusive')}</b>
<div class="lead__in">${stems(1)}</div>
<svg class="dac" viewBox="0 0 300 150"><rect class="dac__box" width="300" height="150" rx="24"/><rect class="dac__lcd" x="26" y="27" width="122" height="54" rx="8"/><text x="38" y="66">44.1</text><circle cx="226" cy="66" r="38"/><path d="M226 66 206 44"/><path class="dac__tick" d="M185 92h0M176 66h0M183 41h0M201 22h0M226 16h0M251 22h0M269 41h0M276 66h0M267 92h0"/><circle cx="102" cy="114" r="10"/><circle cx="134" cy="114" r="10"/><path class="dac__wire" d="M50 114C50 214 150 232 268 214S470 150 620 176 800 220 1400 190"/><circle class="dac__plug" cx="50" cy="114" r="14"/></svg>
</div>
</div></div>
<div class="wrap">
<div class="rates" role="group" aria-label="${t('可以选的采样率和位深', 'Sample rates and bit depths you can choose')}"><p>${['44.1', '48', '88.2', '96', '176.4', '192', '352.8', '384'].map(x => `<span>${x}</span>`).join('')}<i>kHz</i></p><p>${['16', '24', '32'].map(x => `<span>${x}</span>`).join('')}<i>bit</i></p></div>
<div class="facts facts--usb">
${fact(t('比特完美', 'Bit-perfect'), t('优先匹配解码后的格式，软件增益固定在 0 dB，不走软件音量，也不走音效。这时音量键调的是解码器自己的硬件音量。', 'The decoded format is matched first, software gain is fixed at 0 dB, and there is no software volume and no effects. The volume keys then control the hardware volume of the DAC itself.'))}
${fact(t('格式跟着歌走', 'The format follows the song'), t('44.1 kHz 的歌就按 44.1 输出，96 kHz 的就按 96。位深自动匹配，也可以按上面的档位固定。解码器不支持时，转到最接近的格式，还是回到系统播放，由你选。', 'A 44.1 kHz song goes out at 44.1, a 96 kHz one at 96. Bit depth is matched too, or fix either at one of the values above. If the DAC cannot do it, choose between the closest format and the system output.'))}
${fact(t('到底输出了什么，直接写给你看', 'It shows what really goes out'), t('设置页列出输入格式、实际输出和解码器回报的采样率。有重采样、降了位深、转了声道，都会写出来。不能逐个样本验证到耳机的那一端，这一点也写在上面。', 'Settings list the input format, the actual output and the rate reported by the DAC. Resampling, reduced bit depth or converted channels are all stated. It cannot verify every sample all the way to your ears, and it says that too.'))}
${fact(t('息屏了也接着放', 'Keeps going with the screen off'), t('用前台服务和唤醒锁撑着，前后台切换后会自动恢复独占，后台还能单独加大缓冲。系统要限制后台时，设置页会带你去放开。', 'A foreground service and wake lock keep it running, exclusive mode comes back after switching apps, and the background buffer can be larger. If the system restricts it, settings take you to the right place.'))}
${fact(t('延迟和稳定自己选', 'Latency or stability'), t('缓冲有低延迟、均衡、稳定优先三档。传输跟不上时会自己调整，实在不行就退回系统播放。', 'Three buffer profiles: low latency, balanced and stable. The transport adapts when it falls behind, and returns to the system output if it has to.'))}
${fact(t('想要音效也可以', 'Effects, if you want them'), t('默认跳过音效，保证原样输出。关掉比特完美，就能让均衡器和其他音效在独占下照常工作。', 'Effects are skipped by default to keep the signal untouched. Turn bit-perfect off and the equaliser and other effects work in exclusive mode too.'))}
${fact(t('护着耳朵', 'Looks after your ears'), t('切到解码器时会预估峰值音量，太大就先问你一句再放。拦截的阈值能自己改。', 'The app estimates the peak level for the DAC and asks before playing something too loud. You set the threshold.'))}
${fact(t('哪些设备能用', 'Which devices work'), t('UAC 1.0，以及兼容 UAC 2.0 Type I PCM 的解码器和小尾巴。UAC 2.0 异步设备需要有显式反馈端点。不同手机和解码器的组合差别很大，建议实际插上试试。', 'UAC 1.0, and DACs and dongles compatible with UAC 2.0 Type I PCM. Asynchronous UAC 2.0 devices need an explicit feedback endpoint. Phones and DACs vary a lot, so plug yours in and try.'))}
${fact(t('电脑上也有独占', 'Exclusive on the computer too'), t('Windows 版用 WASAPI 独占，采样率跟着歌走，设备不支持就自动回到共享模式。', 'The Windows app uses WASAPI exclusive mode, follows the sample rate of the song, and returns to shared mode if the device does not support it.'), onlyD)}
</div>
</div>
</section>

<section class="sec" id="sound" aria-labelledby="sound-t">
<div class="wrap">
${line('sound', 8, t('<strong>音效引擎是我们自己写的。</strong>均衡、低音、混响、环绕、动态压缩，十几个环节排成一条链，在安卓端和桌面端是同一套算法。手机里调好的声音，复制一段分享码，到电脑上就是一模一样的设置。', '<strong>We wrote the audio engine ourselves.</strong> Equaliser, bass, reverb, surround and compression form one chain of more than a dozen stages, with the same maths on Android and desktop. Copy a share code on your phone and the computer gets exactly the same settings.'), t('下面这块面板和应用里的是同一套预设。拖一拖圆点，或者挑一个，放着歌调，声音会跟着变。', 'This panel has the same presets as the app. Drag the dots or pick one, and if the song is playing you will hear it change.'))}
</div>
<div class="wrap">
<div class="dsp" data-src="${a('assets/js/dsp.mjs')}" data-start="${START.id}">
<div class="dsp__top"><div><p class="dsp__name" aria-live="polite">${START.name[+en]}</p></div>
<div class="dsp__keys"><button class="dsp__play" type="button" data-toggle><svg class="ic ic-play" aria-hidden="true"><use href="#i-play"/></svg><svg class="ic ic-pause" aria-hidden="true"><use href="#i-pause"/></svg><span>${t('放着歌调', 'Play while you tune')}</span></button>
<button class="dsp__power" type="button" role="switch" aria-checked="true" data-power><span>${t('音效', 'Effects')}</span><i></i></button></div></div>
<div class="eqg"><div class="eqg__plot">
<svg viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true"><path class="eqg__grid" d="M0 1H1000M0 100H1000M0 300H1000M0 399H1000"/><path class="eqg__cols" d="${BANDS.map(f => `M${(bandX(f) * 1000).toFixed(1)} 9V391`).join('')}"/><path class="eqg__zero" d="M0 200H1000"/><path class="eqg__area" d="${curve}L1000 200L0 200Z"/><path class="eqg__line" d="${curve}"/></svg>
${BANDS.map((f, i) => `<button class="eqg__dot" type="button" role="slider" aria-orientation="vertical" aria-label="${hz(f)} Hz" aria-valuemin="-12" aria-valuemax="12" aria-valuenow="${START.eq[i]}" style="left:${(bandX(f) * 100).toFixed(2)}%;top:${((.5 - START.eq[i] / 24) * 100).toFixed(2)}%"><span></span></button>`).join('')}
</div><div class="eqg__x" aria-hidden="true">${BANDS.map(f => `<span style="left:${(bandX(f) * 100).toFixed(2)}%">${hz(f)}</span>`).join('')}</div><div class="eqg__y" aria-hidden="true"><span>+12</span><span>0</span><span>−12</span></div></div>
<div class="dsp__sets">${groups.map((g, i) => `<div><h3>${g}</h3><ul>${PRESETS.filter(x => x.group === i).map(x => `<li><button type="button" data-preset="${x.id}" aria-pressed="${x === START}">${x.name[+en]}</button></li>`).join('')}</ul></div>`).join('')}</div>
<ol class="chain" aria-label="${t('处理顺序', 'Processing order')}">${CHAIN.map(([zh, e, read]) => { const v = read(START); return `<li${v ? ' class="on"' : ''}><span>${en ? e : zh}</span><b>${v || ''}</b></li>`; }).join('')}</ol>
<p class="dsp__note">${t('亮着的是这个预设真正用到的环节，没亮的会直接跳过，不占处理器。预设数值和曲线算法跟应用里完全一致；网页上听到的声音由浏览器自带的滤波器近似处理，和应用里会有一点差别。', 'Lit stages are the ones this preset uses. The others are skipped and cost nothing. Preset values and the curve match the app exactly; what you hear on this page is approximated with the browser’s own filters, so the app will sound slightly different.')}</p>
</div>
</div>
<div class="fxs"><ul>${[['fx-presets', t('29 个现成的预设', '29 ready-made presets'), t('按风格、音色、场景和设备分好类。自己调的还能再存 50 个，改名、分享、导入都行。', 'Sorted by genre, tone, scene and device. Save up to 50 of your own, then rename, share or import them.')], ['fx-eq', t('均衡曲线随手拖', 'Drag the curve'), t('10 段均衡之外还有 10 段参数均衡，专门做耳机校正。AutoEQ 的文件直接导入，几千款耳机都有现成的。', 'Ten graphic bands, plus ten parametric ones for headphone correction. Import AutoEQ files directly; thousands of headphones already have one.')], ['fx-space', t('小房间，或者音乐厅', 'A small room or a hall'), t('声场宽度、3D 环绕、交叉馈送和混响分开调。房间多大、墙有多吸音、回声隔多久来，都能改。', 'Stage width, 3D surround, crossfeed and reverb are separate. Set how big the room is, how soft the walls are and how late the echo arrives.')], ['fx-dyn', t('夜里也听得清', 'Clear at night'), t('动态压缩把小声提起来、大声压下去，限幅器守着最后一关，防止破音。', 'The compressor lifts quiet parts and holds back loud ones, and the limiter at the end prevents clipping.')]].map(([k, h, d], i) => `<li style="--n:${i}"><div class="phone">${duo(k, '(max-width:720px) 66vw, 270px', h)}</div><h3>${h}</h3><p>${d}</p></li>`).join('')}</ul></div>
<div class="wrap">
<div class="facts">
${fact(t('关掉就是真的关掉', 'Off means off'), t('总开关一关，声音就完全不经过引擎。设置和原声一样时也会自动跳过，省下这份电。', 'Flip the main switch and audio bypasses the engine entirely. Settings that equal the original are skipped automatically too, which saves power.'))}
${fact(t('一副耳机一套设置', 'One setup per device'), t('蓝牙耳机、有线耳机、USB、HDMI 和外放各记一套音效，换设备时自动切过去。', 'Bluetooth, wired, USB, HDMI and the speaker each remember their own effects, and switching devices switches the setup.'))}
${fact(t('外放单独优化', 'Tuned for the speaker'), t('手机喇叭小，低音和人声容易糊在一起。外放优化只在用喇叭时生效，插上耳机就自动停用。', 'Phone speakers blur bass and voices together. Speaker optimisation works only while the speaker is in use and stops when you plug in headphones.'))}
${fact(t('每首歌一样响', 'Every song equally loud'), t('会记住每首歌的响度，切歌不用再去够音量键。支持 ReplayGain 标签，不同来源还能各给一个偏移。', 'The app remembers how loud each song is, so you stop reaching for the volume keys. ReplayGain tags are supported, with an offset per source.'))}
${fact(t('倍速和音调分开调', 'Speed and pitch, separately'), t('加快速度不会变成尖嗓子，只改音调也不影响速度，练歌、听播客都用得上。', 'Speeding up does not raise the voice, and changing the pitch leaves the speed alone. Handy for practice and podcasts.'))}
${fact(t('省电还是音质，你选', 'Battery or quality'), t('有省电、均衡、高音质三档。处理时输入多少就输出多少，不会额外攒一截延迟。', 'Choose power saving, balanced or high quality. The engine returns exactly as much audio as it receives, so it adds no delay.'))}
</div>
<div class="shotrow"><div class="cut">${crop('effects', [603, en ? 523 : 472], '(max-width:1000px) 92vw, 640px', t('桌面版的音效预设', 'Audio effect presets on desktop'))}</div>
<div class="stack"><div><h3>${t('32-bit 高解析输出', '32-bit high-resolution output')}${tag(onlyA)}</h3><p>${t('不用外接设备，也能让系统通路走 32-bit。打开后响度均衡、声道平衡和倍速会停用，需要这些功能时关掉就行。', 'Send 32-bit audio through the system path without any extra hardware. Loudness, balance and speed are turned off while it is on.')}</p></div><div><h3>${t('投到音箱和电视', 'Cast to speakers and TVs')}${tag(onlyA)}</h3><p>${t('DLNA / UPnP 设备可以扫描，也可以手动填地址。FLAC 原样传过去，设备不认就换成 WAV。投送时由对方解码，本机的音效不参与。', 'Scan for DLNA and UPnP devices or enter an address. FLAC is sent as is, with WAV as a fallback. The other device does the decoding, so local effects do not apply.')}</p></div></div></div>
</div>
</section>

<section class="sec" id="local" aria-labelledby="local-t">
<div class="wrap">
${line('local', 9, t('<strong>没有网也能接着听。</strong>听过的歌会留在缓存里，想留久一点就下载。断网之后，安卓端会自己切到脱机模式，只用本地和缓存里的歌，不会对着一个转圈的图标干等。', '<strong>No network, no problem.</strong> Songs you have played stay in the cache, and downloads stay for good. When the connection drops, the Android app goes offline by itself and sticks to what is on the device, instead of showing a spinner.'))}
</div>
<div class="thread" aria-hidden="true"><i></i></div>
<div class="wrap">
<div class="facts facts--rows">
${fact(t('文件夹就是文件夹', 'Folders stay folders'), t('指定几个目录，或者扫描整个设备，之后新增、改名、删除都会跟上。按歌手、专辑、文件夹看都行，从媒体库移除不会删文件。', 'Choose a few folders or scan the whole device, and later additions, renames and deletions are followed. Browse by artist, album or folder. Removing something from the library never deletes the file.'))}
${fact(t('缺词少图一次补齐', 'Fill in lyrics and covers'), t('多选本地歌曲，批量匹配歌词和封面，直接写进文件，换个播放器也看得到。', 'Select local songs and match lyrics and covers in one go. They are written into the files, so other players see them too.'), onlyA)}
${fact(t('下到哪，叫什么，你定', 'Where and how to save'), t('同时下载 1 到 8 首，默认 6 首。目录和文件名模板都能改，安卓端换目录时，已经下好的歌会跟着搬过去。', 'Run one to eight downloads at once, six by default. Change the folder and the file name pattern. On Android, finished downloads move to the new folder.'))}
${fact(t('断了接着下', 'Picks up where it stopped'), t('下载支持断点续传，应用重启后会恢复没下完的任务。下载音质和在线播放音质分开设置。', 'Downloads resume after an interruption, and unfinished ones come back after a restart. Download quality is separate from streaming quality.'), onlyA)}
${fact(t('缓存自己管好自己', 'A cache that tidies itself'), t('默认上限 1 GB，满了自动清旧的。可以指定保留最近播放的 0 到 1000 首，正在放的那首始终不会被清掉。', 'The limit is 1 GB by default and old songs go first. Choose to keep the last 0 to 1000 songs you played. The one playing is never removed.'), onlyA)}
${fact(t('崩溃了也能进得去', 'It opens even after a crash'), t('闪退或卡死之后，下次会先进安全模式。日志、设置和歌单都能导出来，再决定要不要重置。', 'After a crash or a freeze it starts in safe mode, where you can export logs, settings and playlists before resetting anything.'), onlyA)}
</div>
</div>
</section>

<section class="sec" id="sync" aria-labelledby="sync-t">
<div class="wrap">
${line('sync', 10, t('<strong>歌单改坏了，能退回去。</strong>删错歌、拖乱顺序、手一滑改了名，都不用凭记忆一首一首补。每次改动都有记录，可以撤销、重做，也可以一口气回到某一步之前。', '<strong>When a playlist goes wrong, go back.</strong> Deleted the wrong songs, lost the order or renamed it by accident? You do not have to rebuild it from memory. Every change is recorded, and you can undo it, redo it, or return to any earlier point in one go.'))}
</div>
<div class="undo track" data-scene="undo" data-steps="${back.length}"><div class="pin"><div class="wrap undo__in">
<div class="undo__txt">${back.map((x, i) => `<div data-k="${i}"${i ? '' : ' class="on"'}><h3>${x.title}${i ? '' : tag(onlyA)}</h3><p>${x.text}</p></div>`).join('')}</div>
<div class="undo__list" aria-hidden="true"><div class="undo__name"><b>${t('晚安歌单', 'Goodnight')}</b><b>${t('睡前一小时', 'Bedtime')}</b></div>
<ul>${tiles.map(([k, was], i) => `<li class="${was < 0 ? 'lost' : 'kept'}" style="--x:${i % 3};--y:${Math.floor(i / 3)};--x0:${was < 0 ? i % 3 : was % 3};--y0:${was < 0 ? Math.floor(i / 3) : Math.floor(was / 3)};--n:${i};--w:${was < 0 ? i : was}">${cover(k)}</li>`).join('')}</ul></div>
<div class="phone"><div class="swap">${back.map((x, i) => ['light', 'dark'].map(th => img(`phone-${x.shot}-${shot}-${th}`, [420, 840], '(max-width:720px) 60vw, 340px', th === 'light' ? x.title.replace(/<[^>]+>/g, '') : '', { size: [1344, 2992], attr: `data-${th} data-k="${i}"${i ? '' : ' class="on"'}` })).join('')).join('')}</div></div>
</div></div></div>
<div class="wrap">
<div class="facts">
${fact(t('记录只在这台手机上', 'Records stay on the phone'), t('留 30 天，最多 300 条，不上传。连着拖动排序会并成一条，不会刷满整页。', 'Kept for 30 days and up to 300 entries, never uploaded. Dragging several songs in a row counts as one entry.'), onlyA)}
${fact(t('只看你想查的', 'Filter the list'), t('可以看全部歌单，也可以只看一个。按本机操作、云同步，或者按歌单、歌曲、排序、导入来筛。', 'Look at all playlists or just one. Filter by changes made here or by sync, and by playlist, songs, order or imports.'), onlyA)}
${fact(t('后来又改过也不怕', 'Even after later edits'), t('那一步之后又动过别的，就把能撤的先撤掉，撤不了的会告诉你是哪些。', 'If something else has changed since, it reverses what it can and tells you what it could not.'), onlyA)}
</div>

${part(t('两台设备同时改，<br>也能合到一起', 'Edit on two devices,<br>keep both'), t('歌单、收藏、最近播放和统计写进你自己的 GitHub 私有仓库或 WebDAV，不经过项目维护者的任何服务器。改完 5 秒就同步，平时每小时也会对一次。', 'Playlists, favourites, recent plays and statistics go to your own private GitHub repository or WebDAV, never through a server run by this project. A change syncs after five seconds, with a regular check every hour.'), t('合并时拿手机、电脑和上一次同步的版本三方对比：这边加的留着，那边删的也算数，删掉的歌不会又冒出来。', 'Merging compares the phone, the computer and the last synced version. Songs added on one side stay, songs removed on the other stay removed, and nothing you deleted comes back.'))}
<div class="merge" role="img" aria-label="${t('手机加了两首，电脑删了一首，合并之后两边的改动都在', 'The phone added two songs, the computer removed one, and the merged playlist has both changes')}">
<div class="merge__side merge__side--a"><p><b>${t('手机', 'Phone')}</b>${t('离线时加了两首', 'added two songs offline')}</p><ul>${merge.plus.map(k => `<li class="plus">${cover(k)}</li>`).join('')}${merge.base.map(k => `<li>${cover(k)}</li>`).join('')}</ul></div>
<div class="merge__side merge__side--b"><p><b>${t('电脑', 'Computer')}</b>${t('同一时间删了一首', 'removed one at the same time')}</p><ul>${merge.base.map(k => `<li${k === merge.gone ? ' class="minus"' : ''}>${cover(k)}</li>`).join('')}</ul></div>
<svg class="merge__wire" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 22C50 22 45 50 100 50"/><path d="M0 78C50 78 45 50 100 50"/></svg>
<div class="merge__repo"><p><b>${t('你的 GitHub 仓库或 WebDAV', 'Your GitHub repository or WebDAV')}</b>${t('两边的改动都在', 'both changes are here')}</p><ul>${[...merge.plus, ...merge.base.filter(k => k !== merge.gone)].map((k, i) => `<li style="--n:${i}">${cover(k)}</li>`).join('')}</ul></div>
</div>
<div class="facts">
${fact(t('撞上了不会硬盖', 'Conflicts are never forced'), t('写入前先确认云端没被别人改过，变了就重新合并。合不了的会直说，不会悄悄盖掉另一台的改动。', 'Before writing, it checks that nobody else changed the cloud copy, and merges again if they did. What it cannot merge is reported, never silently overwritten.'))}
${fact(t('同步来的改动也能撤', 'Undo synced changes too'), t('别的设备改了歌单，同步过来会在操作记录里单独标成「云同步」，不想要一样可以撤销。', 'When another device changes a playlist, the activity list marks it as a cloud sync change, and you can undo it like any other.'), onlyA)}
${fact(t('只传改过的部分', 'Only what changed'), t('数据压缩成小块，只传有变化的那几块。歌单再多，加一首歌也只是传一点点。', 'Data is compressed into small blocks and only changed blocks are sent, so adding one song stays a tiny upload however large your library is.'))}
${fact(t('网易云红心两边同步', 'Likes in step with NetEase'), t('可以只存本地、只存网易云，或者两边都同步，新增和取消都会跟着走。', 'Keep likes locally, on NetEase, or in both places, with additions and removals following along.'), onlyA)}
${fact(t('搬家带得走', 'Easy to move'), t('歌单和全部设置能导出成一个文件，可以设密码加密。手机导出的配置，桌面端也读得懂。', 'Export playlists and every setting to one file, with a password if you like. The desktop app reads the file from your phone.'))}
${fact(t('哪些不会上传', 'What never leaves'), t('歌曲文件、平台 Cookie 和播放令牌不参与同步。播放历史默认也不回写给任何平台，想要的话再单独打开。', 'Song files, platform cookies and playback tokens are not synced. Nothing is reported back to any platform unless you turn that on.'))}
</div>

${part(t('听过的歌，<br>都算得出来', 'Your listening,<br>in numbers'), t('按日、周、月、年或任意一段日期，看听了多久、哪些歌手和专辑最多、习惯在星期几几点钟听。统计也会跟着同步，手机和电脑上听的算在一起。', 'Pick a day, week, month, year or any range and see how long you listened, which artists and albums came up most, and on which days and hours. Statistics sync too, so phone and computer count together.'))}
<div class="cut cut--wide rise">${crop('stats', [972, 213], '(max-width:1400px) 92vw, 1240px', t('播放统计：累计时长、播放次数、曲目数和艺人数', 'Listening statistics: total time, plays, tracks and artists'))}</div>
<div class="shotrow shotrow--even"><div class="cut">${crop('mood', [456, en ? 533 : 491], '(max-width:1000px) 92vw, 540px', t('播放统计里的音乐情绪', 'Music moods in listening statistics'))}</div>
<div class="stack"><div><h3>${t('听的是什么心情', 'The moods you play')}</h3><p>${t('每首歌会认出一种或几种情绪，按收听时长汇总。点开某种情绪，就能看到让你这样的是哪些歌。识别结果只留在本机。', 'Each song gets one or more moods, added up by listening time. Open a mood to see which songs it came from. The results stay on your device.')}</p></div>
<div><h3>${t('问问你的 AI', 'Ask your AI')}${tag(onlyA)}</h3><p>${t('打开 MCP 分享后，同一局域网里的 AI 客户端可以查询你任意时段的听歌统计。默认关闭。', 'Turn on MCP sharing and an AI client on the same network can query your statistics for any period. It is off by default.')}</p></div></div></div>
</div>
</section>

<section class="sec" id="together" aria-labelledby="together-t">
<div class="wrap">
${line('together', 11, t('<strong>一起听</strong>有两种房间。隔得远就开云端房间，发个邀请链接，两边的进度、暂停和切歌都对得上。在同一个 Wi-Fi 下用局域网房间，客厅的平板和手里的手机可以一起出声。', '<strong>Listen together</strong> in two kinds of rooms. For friends far away, open a cloud room and send the invite, and position, pauses and skips stay in step. On the same Wi-Fi, a LAN room lets the tablet in the living room and the phone in your hand play as one.'))}
<div class="two">
<div class="cut cut--round rise">${crop('together', [620, 540], '(max-width:720px) 92vw, 600px', t('桌面版的一起听面板', 'The Listen Together panel on desktop'))}</div>
<div class="stack">
<div><h3>${t('谁能切歌，房主说了算', 'The host decides')}</h3><p>${t('播放、进度和音量分开授权，能拖进度的人才能切歌。掉线会自动重连，房主离开再回来，房间也能恢复。', 'Playback, position and volume are separate permissions, and skipping goes with position. Dropped members reconnect, and the room survives the host leaving and coming back.')}</p></div>
<div><h3>${t('局域网里连封面和歌词一起传', 'LAN rooms share everything')}</h3><p>${t('房间会自动被发现，音频直接在设备之间传，等所有人准备好再按同一个时刻开始。每台设备能单独调音量和同步偏移。', 'Rooms are discovered automatically and audio goes straight between devices, starting at the same moment once everyone is ready. Each device has its own volume and sync offset.')}</p></div>
<div><h3>${t('手机和电脑进同一间', 'Phones and computers, same room')}</h3><p>${t('安卓端和桌面端用同一套协议，谁建房都行。', 'Android and desktop speak the same protocol, so either can host.')}</p></div>
<div><h3>${t('服务端可以自己搭', 'Host it yourself')}</h3><p>${t(`云端房间的服务端是开源的，${link('https://github.com/TheSmallHanCat/NeriPlayer-LTW', '一键部署到 Cloudflare Workers')}，再把地址填进设置就行。`, `The cloud room server is open source. ${link('https://github.com/TheSmallHanCat/NeriPlayer-LTW', 'Deploy it to Cloudflare Workers')} and enter the address in settings.`)}</p></div>
</div></div>
</div>
</section>

<section class="sec" id="all" aria-labelledby="all-t">
<div class="wrap">
<h2 id="all-t">${t('全部功能', 'Everything in it')}</h2>
<div class="index">
${index.map(([h, items]) => `<div><h3>${h}</h3><ul>${items.map(([x, o]) => `<li>${x}${o ? tag(o === 'A' ? onlyA : onlyD) : ''}</li>`).join('')}</ul></div>`).join('\n')}
</div>
</div>
</section>

<section class="sec" id="download" aria-labelledby="download-t">
<div class="wrap">
<h2 id="download-t">${t('下载', 'Download')}</h2>
<p class="get__ios">${t('目前没有 iOS 版。可以在安卓手机或者电脑上打开这一页下载。', 'There is no iOS version yet. Open this page on an Android phone or a computer to download.')}</p>
<div class="get">
${systems.map(x => `<div class="get__os" data-sys="${x.k}">
${each(x, (href, cpu, meta) => `<a class="get__btn"${cpu} href="${href}">${ic(x.icon)}<span><b>${x.label}</b><small>${meta}</small></span></a>`)}
<div class="get__txt"><p>${x.note}</p>${x.alt ? `<p>${x.alt}</p>` : ''}</div></div>`).join('\n')}
</div>
<details class="more"><summary>${t('其他系统和全部安装包', 'Other systems and all packages')}</summary>
<ul class="dl">
<li><div><h3>${ic('i-android')}Android</h3><p class="dl__meta">${ver(A)}<br>${day(A.published_at)}</p></div>
<div class="files">${file(A, /arm64-v8a\.apk$/, t('arm64-v8a', 'arm64-v8a'), t('绝大多数手机', 'Most phones'), true)}${file(A, /armeabi-v7a\.apk$/, 'armeabi-v7a', t('较老的 32 位设备', 'Older 32-bit devices'))}${file(A, /x86_64\.apk$/, 'x86_64', t('模拟器、Chromebook', 'Emulators, Chromebooks'))}${file(A, /-x86\.apk$/, 'x86', t('32 位模拟器', '32-bit emulators'))}</div>
<p>${t(`需要 Android 9 以上。想先用新功能，可以在应用内「设置 → 关于 → 软件更新」切到 Nightly 或 CI 通道，或者去 ${link('https://t.me/neriplayer_ci', 'Telegram 构建频道')}。`, `Needs Android 9 or newer. For new features early, switch to the Nightly or CI channel in Settings, About, Software update, or use the ${link('https://t.me/neriplayer_ci', 'Telegram build channel')}.`)}</p></li>
<li><div><h3>${ic('i-win')}Windows</h3><p class="dl__meta">${ver(D)}<br>${day(D.published_at)}</p></div>
<div class="files">${file(D, /x64-setup\.exe$/, t('安装程序', 'Installer'), 'x64', true)}</div>
<p>${t('安装包没有代码签名，SmartScreen 可能会提示，点「更多信息」后继续。缺少 WebView2 运行时的话，安装程序会自动装上。', 'The installer is not code signed, so SmartScreen may warn you. Choose More info to continue. If the WebView2 runtime is missing, the installer adds it.')}</p></li>
<li><div><h3>${ic('i-apple')}macOS</h3><p class="dl__meta">${ver(D)}<br>${day(D.published_at)}</p></div>
<div class="files">${file(D, /aarch64.*\.dmg$/, t('Apple 芯片', 'Apple silicon'), 'macOS 11+', true)}${file(D, /x64.*\.dmg$/, 'Intel', 'macOS 10.15+')}</div>
<p>${t('应用没有经过 Apple 公证。第一次打开被拦时，到「系统设置 → 隐私与安全性」里点「仍要打开」。', 'The app is not notarised by Apple. If the first launch is blocked, go to System Settings, Privacy &amp; Security and choose Open Anyway.')}</p></li>
<li><div><h3>${ic('i-linux')}Linux</h3><p class="dl__meta">${ver(D)}<br>${day(D.published_at)}</p></div>
<div class="files">${file(D, /AppImage/, 'AppImage', t('解压后运行', 'Unpack, then run'), true)}${file(D, /\.deb$/, '.deb', 'Debian, Ubuntu')}${file(D, /\.rpm$/, '.rpm', 'Fedora, openSUSE')}</div>
<p>${t('需要 glibc 2.35 以上，例如 Ubuntu 22.04、Debian 12。光敏性癫痫提示：Linux 上的动态背景可能闪烁，默认关闭，请不要手动打开。', 'Needs glibc 2.35 or newer, such as Ubuntu 22.04 or Debian 12. Photosensitivity warning: the moving backdrop can flicker on Linux. It is off by default, so please leave it off.')}</p></li>
</ul>
</details>
<p class="small" style="margin-top:26px">${t(`更新内容见 ${link(A.html_url, '安卓端发布页')}和 ${link(D.html_url, '桌面端发布页')}，每个安装包都附 SHA-256 校验值。想从源码构建，看 ${link(GH + '#快速体验--getting-started', '构建说明')}。`, `See what changed on the ${link(A.html_url, 'Android')} and ${link(D.html_url, 'desktop')} release pages, where every file has a SHA-256 checksum. To build from source, read the ${link(GH + '/blob/master/README_EN.md', 'guide')}.`)}</p>
</div>
</section>

<section class="sec" id="faq" aria-labelledby="faq-t">
<div class="wrap">
<h2 id="faq-t">${t('常见问题', 'Questions')}</h2>
<div class="faq">
${[
    [t('换个设备，下载的歌会跟着同步吗？', 'Do downloaded songs sync to another device?'), t('不会。同步的是歌单、收藏、历史和统计，音频文件需要在新设备上重新下载。', 'No. Playlists, favourites, history and statistics sync. Audio files have to be downloaded again on the new device.')],
    [t('本地歌曲能和在线歌曲放进同一张歌单吗？', 'Can local and online songs share a playlist?'), t('可以。多选本地歌曲后添加到自建歌单，就能和在线歌曲混着排。', 'Yes. Select local songs and add them to one of your playlists, next to online ones.')],
    [t('需要会员吗？', 'Do I need a paid account?'), t('应用本身免费。各平台的会员歌曲仍按你自己账号的权限播放，NeriPlayer 不提供绕过付费或地区限制的办法。', 'The app is free. Members-only music on each platform still depends on your own account. NeriPlayer does not bypass payment or region limits.')],
    [t('为什么有些歌不能逐字显示？', 'Why do some songs not show word by word?'), t('逐字显示需要歌词自带每个字的时间。可以在「获取歌曲信息」里换一个歌词来源或歌曲版本。', 'That needs lyrics with a time for every word. Try another lyric source or version in Get song info.')],
    [t('YouTube Music 登录了还是打不开？', 'Signed in to YouTube Music but it will not load?'), t('先用同样的网络打开 YouTube Music 网页版确认能用。它仍受网络、地区和账号限制。', 'Check that the YouTube Music website works on the same network first. It still depends on your network, region and account.')],
    [t('USB 独占时怎么调音量？', 'How do I change the volume in USB exclusive mode?'), t('关闭「比特完美输出」时，音量键照常可用。打开后音量键调的是解码器的硬件音量，需要解码器支持。', 'With bit-perfect output off, the volume keys work as usual. With it on, they control the hardware volume of the DAC, if it has one.')],
    [t('旧版本升级要注意什么？', 'Anything to know before updating?'), t('数据库升级后不能再装回旧版本，升级前最好在设置里导出一份备份。', 'After the database is upgraded you cannot go back to an older version, so export a backup in settings first.')],
  ].map(([q, x]) => `<details><summary>${q}</summary><p>${x}</p></details>`).join('\n')}
</div>
<p class="small" style="margin-top:24px">${t(`没找到答案，可以到 ${link(GH + '/discussions', 'GitHub 讨论区')}问，或者${link(GH + '/issues', '提交问题')}。`, `Still stuck? Ask in ${link(GH + '/discussions', 'GitHub Discussions')} or ${link(GH + '/issues', 'open an issue')}.`)}</p>
</div>
</section>
</main>

<footer class="end night" data-nav="night">
<div class="end__sky"><div class="sky" aria-hidden="true"><canvas data-sky="end"></canvas></div>
<svg class="end__ridge" viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden="true"><path d="M0 220V150c88-8 150-64 250-62 104 2 142 56 246 52 120-4 176-96 306-92 104 4 150 70 246 74 92 4 130-44 214-40 72 4 118 46 178 44v94z"/></svg></div>
<div class="wrap end__in">
<div data-line="13" class="ln"><div class="ln__h"><h2>${en ? enWords(13) : zhWords(13)}</h2>${seek(13)}</div>
<p>${t('名字和图标的灵感，来自《星空鉄道とシロの旅》里的风又音理。', 'The name and the icon are inspired by Neri from “Hoshizora Tetsudou to Shiro no Tabi”.')}</p></div>
<div class="foot">
<div><h3>${t('项目', 'Project')}</h3>${link(GH, t('安卓端源码', 'Android source'))}${link(GD, t('桌面端源码', 'Desktop source'))}${link(GH + '/blob/master/LICENSE', 'GPL-3.0')}</div>
<div><h3>${t('参与', 'Take part')}</h3>${link(GH + '/issues', t('反馈问题', 'Report a problem'))}${link(GH + '/blob/master/' + t('CONTRIBUTING.md', 'CONTRIBUTING_EN.md'), t('贡献指南', 'Contributing'))}${link(GH + '/graphs/contributors', t('贡献者', 'Contributors'))}</div>
<div><h3>${t('频道', 'Channels')}</h3>${link('https://t.me/ouom_pub', t('Telegram 公告', 'Telegram news'))}${link('https://t.me/neriplayer_ci', t('构建频道', 'Build channel'))}</div>
<div><h3>${t('鸣谢', 'Thanks to')}</h3>${link('https://github.com/amll-dev/applemusic-like-lyrics', 'applemusic-like-lyrics')}${link(GH + t('#鸣谢--reference', '/blob/master/README_EN.md#reference'), t('完整鸣谢名单', 'Full acknowledgements'))}</div>
</div>
<div class="legal">
<p>${t('本项目仅供学习与研究使用，请只在你拥有权利、授权或平台规则允许的范围内访问和播放内容。项目不提供媒体内容，不提供规避付费、DRM 或地区限制的方案，也不接受任何形式的赞助或捐赠。', 'This project is for learning and research. Only access and play content you have the right to. It provides no media, no way around payment, DRM or region limits, and accepts no sponsorship or donations.')}</p>
<p>${t('网易云音乐、哔哩哔哩、YouTube Music 等名称归各自权利人所有，与本项目没有隶属关系。页面里的示例歌曲和封面由 NeriPlayer 自己制作。', 'NetEase Cloud Music, Bilibili, YouTube Music and other names belong to their owners and are not affiliated with this project. The sample songs and covers on this page were made for NeriPlayer.')}</p>
</div>
</div>
</footer>

<div class="mini" id="mini" role="region" aria-label="${t('演示播放器', 'Demo player')}" data-player>
<img src="${a('assets/img/covers/startrail.jpg')}" width="44" height="44" loading="lazy" alt="">
<div class="mini__txt"><b>${t('星轨', 'Startrail')}</b><span data-cur>Neri Line</span></div>
<button type="button" data-toggle aria-label="${t('播放或暂停', 'Play or pause')}">${ic('i-play', 'ic-play')}${ic('i-pause', 'ic-pause')}</button>
<i class="mini__bar"></i>
</div>

<script type="application/json" id="song">${JSON.stringify({ src: a('assets/audio/startrail.mp3'), len: SONG_LENGTH, idle: IDLE_AT, lines: SONG.map(l => [l[0], l[1], [l[0], ...l[3]], en ? l[4] : l[2].join('')]), say: [t('播放《星轨》', 'Play Startrail'), t('暂停', 'Pause')] })}</script>
<script src="${a('assets/js/main.js')}" defer></script>
</body>
</html>
`;
}
