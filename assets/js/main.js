/* NeriPlayer 官网交互。滚动特效写在 CSS 里，由合成线程执行；这里只管歌曲、歌词和需要换内容的几幕。
   没在播放、也没在滚动时没有任何逐帧循环；音频点了播放才下载。 */
(() => {
  const $ = (q, r = document) => r.querySelector(q);
  const $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const root = document.documentElement;
  const song = JSON.parse($('#song').textContent);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const watch = (els, fn, rootMargin = '0px') => {
    const io = new IntersectionObserver(es => es.forEach(e => fn(e.target, e.isIntersecting, e, io)), { rootMargin });
    els.forEach(el => io.observe(el));
  };

  /* ---------- 星轨：歌放得越久，弧线越长；滚动时整片天空绕着北极星转（CSS） ---------- */
  const INK = ['#ffffff', '#cfc6ff', '#a9b5f5', '#f3d3b4'];
  const skies = $$('canvas[data-sky]').map(el => ({ el, box: el.closest('.skybox, .end__sky'), end: el.dataset.sky === 'end', seen: false, stars: [], drawn: -1 }));
  function seedSky(s) {
    const { clientWidth: w, clientHeight: h, offsetTop: dy } = s.el;
    const k = Math.min(devicePixelRatio || 1, w > 1000 ? 1.5 : 2);
    s.el.width = w * k;
    s.el.height = h * k;
    s.k = k;
    const top = s.box.getBoundingClientRect().top;
    const quiet = $$(s.end ? '.end .ln > p, .end h2' : '.hero__copy, h1').map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.top - top, r.bottom - top, /^H/.test(e.tagName) ? .5 : .2]; });
    // 北极星的位置，所有弧线都绕着它转。开场时放在正文右上方的空处，窄屏放在标题上方
    s.x = w * (s.end ? .82 : .87);
    const y = s.end ? h * .3 : w > 1080 ? clamp($('.hero__copy').getBoundingClientRect().top - top - 64, 104, 320) : 92;
    s.y = y - dy;
    if (!s.end) { s.el.parentNode.style.setProperty('--px', `${s.x}px`); s.el.parentNode.style.setProperty('--py', `${y}px`); }
    const reach = Math.hypot(Math.max(s.x, w - s.x), Math.max(s.y, h - s.y));
    let n = 7;
    const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
    s.stars = Array.from({ length: Math.round(Math.min(340, 120 + w / 6)) }, () => ({
      r: 14 + reach * Math.sqrt(rnd()), a: rnd() * Math.PI * 2, w: .5 + rnd() ** 3 * 1.7, o: .16 + rnd() ** 2 * .62, c: INK[Math.floor(rnd() ** 1.6 * 4)],
    }));
    // 弧线经过正文的地方画淡一些，不和字抢
    for (const p of s.stars) {
      const x = s.x + p.r * Math.cos(p.a - .1);
      const py = y + p.r * Math.sin(p.a - .1);
      for (const q of quiet) if (x > q[0] - 50 && x < q[1] + 30 && py > q[2] - 40 && py < q[3] + 40) p.o *= q[4];
    }
    s.drawn = -1;
  }
  function drawSky(s, t) {
    const sweep = s.end ? .95 : .06 + t / song.len * .9;
    if (Math.abs(sweep - s.drawn) < .0012) return;
    s.drawn = sweep;
    const g = s.el.getContext('2d');
    g.setTransform(s.k, 0, 0, s.k, 0, 0);
    g.clearRect(0, 0, s.el.clientWidth, s.el.clientHeight);
    g.lineCap = 'round';
    for (const p of s.stars) {
      g.beginPath();
      g.arc(s.x, s.y, p.r, p.a - sweep, p.a);
      g.globalAlpha = p.o;
      g.lineWidth = p.w;
      g.strokeStyle = p.c;
      g.stroke();
    }
    g.globalAlpha = .95;
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(s.x, s.y, 1.9, 0, 7);
    g.fill();
  }

  /* ---------- 歌词 ----------
     和应用一样：一道半个字宽的柔光从左扫到右，位置按每个字的真实宽度和时间算；
     唱到的字浮起一点，换行时各行依次弹上去（CSS 里的弹簧曲线） */
  const lineAt = t => { let i = 0; while (i + 1 < song.lines.length && song.lines[i + 1][0] <= t) i++; return i; };
  function sung(i, count, t) {
    const [from, to, starts] = song.lines[i];
    if (count === starts.length) return starts.filter(s => s <= t).length;
    return t < from ? 0 : Math.min(count, Math.floor((t - from) / (to - from) * count) + 1);
  }
  function light(words, n) {
    if (words.lit === n) return;
    words.lit = n;
    words.forEach((w, k) => w.classList.toggle('on', k < n));
  }
  const lists = $$('.lyr').map(el => ({ el, ol: $('ol', el), inSong: !!el.closest('[data-scene=song]'), seen: false, i: -1, items: $$('li', el).map(li => ({ li, b: $('b', li), words: $$('.w', li), cuts: null })) }));
  function paintList(l, t) {
    const i = lineAt(t);
    if (i !== l.i) {
      l.i = i;
      l.ol.style.setProperty('--i', i);
      l.items.forEach(({ li, words }, k) => {
        // 唱过的行比没唱的多糊一级
        li.className = k === i ? 'now' : `b${Math.min(Math.abs(k - i) + (k < i), 3)}`;
        if (k !== i) light(words, 0);
      });
    }
    const it = l.items[i];
    if (!it.cuts) {
      const css = getComputedStyle(l.el);
      const x = it.b.offsetLeft;
      it.cuts = { at: it.words.map(w => [w.offsetLeft - x, w.offsetWidth]), fade: parseFloat(css.getPropertyValue('--fade')) * parseFloat(css.fontSize) };
      it.cuts.all = it.cuts.at.reduce((m, [a, w]) => Math.max(m, a + w), 1);
    }
    const [, to, starts] = song.lines[i];
    const n = sung(i, it.words.length, t);
    light(it.words, n);
    const { at, fade, all } = it.cuts;
    let x = 0;
    if (n) {
      const end = n < starts.length ? starts[n] : to;
      x = at[n - 1][0] + at[n - 1][1] * clamp((t - starts[n - 1]) / (end - starts[n - 1]), 0, 1);
    }
    const edge = Math.round((x / all * (all + fade) - fade) * 4) / 4;
    if (it.edge === edge) return;
    it.edge = edge;
    it.b.style.setProperty('--x0', `${edge}px`);
    it.b.style.setProperty('--x1', `${edge + fade}px`);
  }

  /* ---------- 播放演示曲 ---------- */
  let audio = null;
  const played = [];
  let time = song.idle;
  let frame = 0;
  let playing = false;
  let live = false;
  let line = -2;
  const heads = $$('.ln[data-line]').map(el => ({ el, i: +el.dataset.line, words: $$('h2 .w', el) }));
  const clip = $('[data-pclip]');
  const now = $('[data-now]');
  const clip2 = $('[data-hclip]');
  const now2 = $('[data-now2]');
  const mini = $('#mini');
  const cur = $('[data-cur]');
  const bar = $('.mini__bar');
  const say = $$('[data-toggle-label]');
  const write = (el, s) => { if (el.textContent !== s) el.textContent = s; };

  function paintSong(t) {
    for (const l of lists) if (l.inSong && l.seen) paintList(l, t);
    clip2.setAttribute('width', (160 * t / song.len).toFixed(1));
    write(now2, clock(t).padStart(5, '0'));
  }
  function paint(t) {
    const i = lineAt(t);
    if (i !== line) {
      line = i;
      for (const h of heads) if (h.i !== i) { h.el.classList.remove('is-singing'); light(h.words, 0); }
      cur.textContent = song.lines[i][3];
    }
    for (const l of lists) if (!l.inSong && l.seen) paintList(l, t);
    for (const h of heads) if (h.i === i) {
      const on = live && t >= song.lines[i][0] - .2 && t <= song.lines[i][1] + .6;
      h.el.classList.toggle('is-singing', on);
      if (on) light(h.words, sung(i, h.words.length, t));
    }
    clip.setAttribute('width', (380 * t / song.len).toFixed(1));
    write(now, clock(t));
    if (live) bar.style.transform = `scaleX(${(t / song.len).toFixed(4)})`;
    for (const s of skies) if (s.seen) drawSky(s, t);
    if (playing) paintSong(t);
  }
  function tick() {
    time = audio.currentTime;
    paint(time);
    frame = requestAnimationFrame(tick);
  }
  function setPlaying(on) {
    playing = on;
    root.classList.toggle('is-playing', on);
    for (const s of say) s.textContent = song.say[+on];
    cancelAnimationFrame(frame);
    if (on) frame = requestAnimationFrame(tick);
  }
  function load() {
    if (audio) return;
    audio = new Audio(song.src);
    audio.addEventListener('play', () => { live = true; setPlaying(true); showMini(); played.forEach(f => f()); });
    audio.addEventListener('pause', () => setPlaying(false));
    audio.addEventListener('ended', () => {
      live = false;
      setPlaying(false);
      audio.currentTime = time = song.idle;
      line = -2;
      paint(time);
      showMini();
    });
  }
  function play(from) {
    load();
    if (from !== undefined) audio.currentTime = time = from;
    audio.play().catch(() => setPlaying(false));
  }

  /* 页面里已经看得到播放窗口时，迷你播放器就不出来挡着 */
  const stages = new Set();
  function showMini() { mini.classList.toggle('on', live && !stages.size); }
  watch($$('.stage .win, .song .pin'), (el, on) => { stages[on ? 'add' : 'delete'](el); showMini(); }, '-25% 0px');

  /* ---------- 停住的几幕：滚到第几步，就换第几份内容 ---------- */
  const scenes = $$('[data-scene]').map(el => ({ el, pin: $('.pin', el), n: +el.dataset.steps || 0, k: 0, seen: false, top: 0, len: 0, parts: $$('[data-k]', el), keys: $$('[data-go]', el) }));
  const measure = s => { s.top = s.el.getBoundingClientRect().top + scrollY; s.len = s.el.offsetHeight - s.pin.offsetHeight; };
  function show(s, k) {
    if (k === s.k) return;
    s.k = k;
    for (const p of s.parts) p.classList.toggle('on', +p.dataset.k === k);
    const bg = s.parts[k].style.backgroundImage.match(/rgb\([^)]*\)/);
    if (bg) nav.style.setProperty('--tone', bg[0]);
    s.keys.forEach((b, i) => {
      const tab = b.getAttribute('role') === 'tab';
      b.setAttribute(tab ? 'aria-selected' : 'aria-pressed', String(i === k));
      if (tab) b.tabIndex = i === k ? 0 : -1;
    });
  }
  function go(s, k, focus) {
    measure(s);
    if (s.len > 40) scrollTo({ top: s.top + (k + .5) / s.n * s.len });
    else show(s, k);
    if (focus) s.keys[k].focus({ preventScroll: true });
  }
  const [FROM, TO] = [song.lines[5][0] - .1, song.lines[9][1]];
  function step() {
    queued = 0;
    for (const s of scenes) if (s.seen && s.len > 40) {
      const p = clamp((scrollY - s.top) / s.len, 0, 1);
      if (s.n) show(s, Math.min(s.n - 1, Math.floor(p * s.n)));
      else if (!playing) paintSong(FROM + (TO - FROM) * p);
    }
  }
  let queued = 0;
  const onScroll = () => { if (!queued && scenes.some(s => s.seen)) queued = requestAnimationFrame(step); };
  addEventListener('scroll', onScroll, { passive: true });
  const sceneOf = new Map(scenes.map(s => [s.el, s]));
  watch(scenes.map(s => s.el), (el, on) => { const s = sceneOf.get(el); s.seen = on; if (on) { measure(s); onScroll(); } }, '10% 0px');
  // 没看过的截图先不下载，快滚到时才准备
  watch(scenes.map(s => s.el), (el, on, e, io) => { if (on) { el.classList.add('is-warm'); io.unobserve(el); } }, '120% 0px');

  const listOf = new Map(lists.map(l => [l.el, l]));
  watch(lists.map(l => l.el), (el, on) => {
    const l = listOf.get(el);
    l.seen = on;
    if (!on) return;
    if (!l.inSong || playing) paintList(l, time);
    else if (scenes.some(s => !s.n && s.len > 40)) onScroll();
    else paintSong(song.idle);
  });
  // 字体到位或者宽度变了，每个字的位置要重新量
  const remeasure = () => {
    for (const l of lists) { for (const it of l.items) { it.cuts = null; it.edge = null; } if (l.seen) paintList(l, l.inSong && !playing ? song.lines[l.i < 0 ? 6 : l.i][0] : time); }
    for (const s of scenes) if (s.seen) measure(s);
    onScroll();
  };
  document.fonts?.ready.then(remeasure);

  document.addEventListener('click', e => {
    const key = e.target.closest('[data-go]');
    if (key) return go(sceneOf.get(key.closest('[data-scene]')), +key.dataset.go);
    const seek = e.target.closest('[data-seek]');
    if (seek) return play(+seek.dataset.seek);
    if (e.target.closest('[data-toggle]')) {
      if (audio && !audio.paused) audio.pause();
      else play(audio ? undefined : song.lines[lineAt(song.idle)][0]);
    }
  });
  for (const box of $$('[role=tablist]')) box.addEventListener('keydown', e => {
    const s = sceneOf.get(box.closest('[data-scene]'));
    const to = { ArrowRight: s.k + 1, ArrowLeft: s.k - 1, Home: 0, End: s.n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    go(s, (to + s.n) % s.n, true);
  });

  /* ---------- 进入视野 ---------- */
  const skyOf = new Map(skies.map(s => [s.box, s]));
  watch(skies.map(s => s.box), (el, on) => {
    const s = skyOf.get(el);
    s.seen = on;
    if (on) { if (!s.stars.length) seedSky(s); drawSky(s, time); }
  });
  let width = innerWidth;
  addEventListener('resize', () => {
    for (const s of scenes) if (s.seen) measure(s);
    // 手机地址栏收起只改高度，不用重画
    if (innerWidth === width) return;
    width = innerWidth;
    for (const s of skies) { s.stars = []; if (s.seen) { seedSky(s); drawSky(s, time); } }
    remeasure();
  });
  if (!still.matches) {
    const late = heads.map(h => h.el).filter(el => el.getBoundingClientRect().top > innerHeight);
    late.forEach(el => el.classList.add('pre'));
    watch(late, (el, on, e, io) => { if (on) { el.classList.add('in'); io.unobserve(el); } }, '0px 0px -16%');
  }
  // 顶栏跟着下面那一节的底色走
  const nav = $('#nav');
  const tint = $('meta[name="theme-color"]');
  const under = new Set();
  watch($$('[data-nav]'), (el, on) => {
    under[on ? 'add' : 'delete'](el);
    // 在最顶上往下拉时，首屏会离开顶栏，这时仍按夜空算
    const tone = [...under].pop()?.dataset.nav || (scrollY > 0 ? 'page' : 'night');
    nav.dataset.tone = tone;
    const page = getComputedStyle(root);
    tint.content = tone === 'page' ? page.getPropertyValue('--bg').trim() : '#0c0c20';
  }, '-4% 0px -95%');
  watch([$('#edge')], (el, on) => nav.classList.toggle('is-scrolled', !on));

  /* ---------- 音效面板：快滚到时才加载 ---------- */
  watch($$('.dsp'), (el, on, e, io) => {
    if (!on) return;
    io.unobserve(el);
    import(new URL(el.dataset.src, location)).then(m => m.mount(el, { en: root.lang === 'en', audio: () => audio, onPlay: f => played.push(f) }));
  }, '80% 0px');

  /* ---------- 控件 ---------- */
  $('#theme').addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('np-theme', next); } catch { /* 隐私模式下存不了就算了 */ }
  });
  $('#tr').addEventListener('click', e => {
    const hidden = $('.song').classList.toggle('hide-tr');
    e.currentTarget.setAttribute('aria-pressed', String(!hidden));
  });
  $('.btn--more').addEventListener('click', () => { $('.more').open = true; });
  // Intel 的 Mac 换成 Intel 安装包。只有 Chromium 内核的浏览器会说，其余的默认给 Apple 芯片版
  if (root.dataset.os === 'mac') navigator.userAgentData?.getHighEntropyValues(['architecture']).then(v => { if (v.architecture === 'x86') root.dataset.cpu = 'x86'; }, () => {});
  if (/Mac/.test(navigator.platform)) for (const k of $$('kbd[data-mod]')) k.textContent = '⌘';
})();
