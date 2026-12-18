/* 音效一节。预设的数值和频响曲线的算法都照应用来：RBJ 滤波器，48 kHz，十段 Q 1.41，搁架 Q .707。
   构建页面时用它画初始曲线；浏览器里快滚到这一节才加载，试听用 Web Audio 搭一条相近的处理链。 */
export const BANDS = [31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const RANGE = 12;

const p = (id, group, zh, en, eq, more = {}) => ({ id, group, name: [zh, en], eq: eq || BANDS.map(() => 0), ...more });
export const PRESETS = [
  p('flat', 0, '原声', 'Original'),
  p('pop', 0, '流行', 'Pop', [0, 1, 2, 1, 0, -.5, 1, 2, 2.5, 2], { vocal: .2 }),
  p('rock', 0, '摇滚', 'Rock', [3, 3, 2, 0, -1, -.5, 1, 2.5, 3, 3], { warmth: .15 }),
  p('classical', 0, '古典', 'Classical', [1, 1, .5, 0, 0, 0, -.5, .5, 1.5, 2], { width: 1.1, reverb: .12, room: .75, damp: .45, pre: 20 }),
  p('jazz', 0, '爵士', 'Jazz', [1.5, 1, 1, 1.5, 0, -.5, .5, 1.5, 2, 1.5], { warmth: .25 }),
  p('electronic', 0, '电子', 'Electronic', [4, 3.5, 2, 0, -1, 0, 1, 2, 3, 3], { virtual: .25, width: 1.15 }),
  p('hip_hop', 0, '嘻哈', 'Hip-hop', [4.5, 4, 2.5, 1, -.5, -.5, 1, 1, 1.5, 1], { virtual: .3 }),
  p('rnb', 0, 'R&B', 'R&B', [3, 3, 2, 1, -.5, 0, 1, 1.5, 1.5, 1], { warmth: .2 }),
  p('folk', 0, '民谣', 'Folk', [.5, 1, 1.5, 1, 0, 0, 1, 2, 2, 1.5], { warmth: .15 }),
  p('metal', 0, '金属', 'Metal', [3, 2.5, 1, -1, -2, -1, 1, 3, 3.5, 3]),
  p('acg', 0, '二次元', 'Anime & games', [1, 1, .5, 0, 0, .5, 1.5, 2.5, 3, 2.5], { vocal: .3, clarity: .2 }),
  p('piano', 0, '钢琴', 'Piano', [0, 0, .5, 1, .5, 0, .5, 1, 1.5, 1], { reverb: .08 }),
  p('vocal_boost', 1, '人声增强', 'Vocal boost', [-2, -1.5, -1, 0, 1, 2.5, 3, 2.5, 1, 0], { vocal: .4 }),
  p('bass_boost', 1, '低音增强', 'Bass boost', [1, 1, .5, 0, 0, 0, 0, 0, 0, 0], { bass: 7, virtual: .25 }),
  p('deep_bass', 1, '超重低音', 'Deep bass', [2, 1.5, .5, 0, -.5, 0, 0, 0, 0, 0], { bass: 8, bassHz: 80, virtual: .45, monoBass: 120 }),
  p('treble_boost', 1, '高音增强', 'Treble boost', null, { treble: 5, trebleHz: 6000, clarity: .2 }),
  p('warm', 1, '温暖黑胶', 'Warm vinyl', null, { warmth: .6, treble: -3, trebleHz: 9000, crossfeed: .1 }),
  p('live', 2, '现场演唱会', 'Live concert', null, { width: 1.3, surround: .2, reverb: .35, room: .85, damp: .4, pre: 25 }),
  p('concert_hall', 2, '音乐厅', 'Concert hall', null, { width: 1.2, reverb: .4, room: .95, damp: .3, pre: 40 }),
  p('cinema', 2, '影院', 'Cinema', null, { bass: 4, virtual: .3, surround: .6, reverb: .15, room: .7, squeeze: .25 }),
  p('surround_3d', 2, '3D 环绕', '3D surround', null, { surround: .8, width: 1.5 }),
  p('karaoke', 2, 'K 歌伴奏', 'Karaoke', null, { removal: .9, reverb: .25, room: .6 }),
  p('night', 2, '深夜模式', 'Night mode', null, { bass: -2, treble: -1, squeeze: .7 }),
  p('spoken', 2, '有声书 / 播客', 'Podcasts & audiobooks', [-6, -4, -2, 0, 1, 2, 3, 2, 0, -1], { mono: true, vocal: .5, squeeze: .5 }),
  p('loudness_max', 2, '响度最大化', 'Maximum loudness', null, { squeeze: .85, ceiling: -.5 }),
  p('headphone_hifi', 3, '耳机 Hi-Fi', 'Headphone Hi-Fi', [1, .5, 0, 0, 0, 0, .5, 1, 1, .5], { crossfeed: .35, clarity: .1 }),
  p('studio', 3, '录音棚监听', 'Studio monitor', null, { crossfeed: .3, reverb: .05, room: .25 }),
  p('car', 3, '车载', 'In the car', null, { bass: 3, treble: 2, vocal: .2, squeeze: .3 }),
  p('small_speaker', 3, '小音箱', 'Small speaker', [0, 0, 1, 1, 0, 0, 1, 2, 2, 1], { virtual: .5, monoBass: 150, squeeze: .35 }),
];

/* 处理链，顺序就是引擎里的顺序。返回值是这一环当前的读数，没有读数就是被跳过了 */
const pct = v => v ? `${Math.round(v * 100)}%` : '';
const db = v => v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} dB` : '';
export const CHAIN = [
  ['均衡器', 'Equaliser', s => s.eq.some(Boolean) && db(s.eq.reduce((a, b) => Math.abs(b) > Math.abs(a) ? b : a))],
  ['耳机校正', 'Param. EQ', () => ''],
  ['低音', 'Bass', s => db(s.bass)],
  ['高音', 'Treble', s => db(s.treble)],
  ['虚拟低音', 'Virtual bass', s => pct(s.virtual)],
  ['温暖度', 'Warmth', s => pct(s.warmth)],
  ['清晰度', 'Clarity', s => pct(s.clarity)],
  ['人声', 'Vocals', s => pct(s.vocal) || (s.removal ? `−${pct(s.removal)}` : '')],
  ['声场宽度', 'Width', s => s.mono ? '0%' : pct(s.width) || (s.monoBass ? `${s.monoBass} Hz` : '')],
  ['交叉馈送', 'Crossfeed', s => pct(s.crossfeed)],
  ['3D 环绕', '3D surround', s => pct(s.surround)],
  ['混响', 'Reverb', s => pct(s.reverb)],
  ['外放优化', 'Speaker', () => ''],
  ['动态压缩', 'Dynamics', s => pct(s.squeeze)],
  ['防破音', 'Limiter', s => `${String(s.ceiling ?? -1).replace('-', '−')} dB`],
];

/* ---------- 频响曲线 ---------- */
const RATE = 48000;
function biquad(type, hz, gain, q) {
  const w = 2 * Math.PI * hz / RATE;
  const c = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  const A = 10 ** (gain / 40);
  let k;
  if (type === 'peak') k = [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A];
  else {
    const r = 2 * Math.sqrt(A) * al;
    const s = type === 'low' ? 1 : -1;
    k = [A * (A + 1 - s * (A - 1) * c + r), s * 2 * A * (A - 1 - s * (A + 1) * c), A * (A + 1 - s * (A - 1) * c - r), A + 1 + s * (A - 1) * c + r, -s * 2 * (A - 1 + s * (A + 1) * c), A + 1 + s * (A - 1) * c - r];
  }
  return k.map(v => v / k[3]);
}
function level([b0, b1, b2, , a1, a2], hz) {
  const w = 2 * Math.PI * hz / RATE;
  const c = Math.cos(w);
  const d = Math.cos(2 * w);
  return 10 * Math.log10((b0 * b0 + b1 * b1 + b2 * b2 + 2 * (b0 * b1 + b1 * b2) * c + 2 * b0 * b2 * d) / (1 + a1 * a1 + a2 * a2 + 2 * (a1 + a1 * a2) * c + 2 * a2 * d));
}
const [LOW, HIGH] = [Math.log(20), Math.log(20000)];
export const bandX = hz => (Math.log(hz) - LOW) / (HIGH - LOW);
export const gainY = g => .5 - g / RANGE / 2;
/** 整条频响，0 到 1 之间均匀取点 */
export function response(s, points = 120) {
  const f = s.eq.map((g, i) => Math.abs(g) > .01 && biquad('peak', BANDS[i], g, 1.41)).filter(Boolean);
  if (s.bass) f.push(biquad('low', s.bassHz || 100, s.bass, .707));
  if (s.treble) f.push(biquad('high', s.trebleHz || 8000, s.treble, .707));
  return Array.from({ length: points }, (_, i) => f.reduce((sum, k) => sum + level(k, Math.exp(LOW + (HIGH - LOW) * i / (points - 1))), 0));
}
export function path(values, w = 1000, h = 400) {
  return values.map((v, i) => `${i ? 'L' : 'M'}${(i / (values.length - 1) * w).toFixed(1)} ${(gainY(Math.max(-RANGE, Math.min(RANGE, v))) * h).toFixed(1)}`).join('');
}

/* ---------- 试听：一条和应用相近的处理链 ---------- */
function engine(audio) {
  const ctx = new AudioContext();
  const gain = (v = 1) => new GainNode(ctx, { gain: v });
  const filter = (type, frequency, Q = .707, g = 0) => new BiquadFilterNode(ctx, { type, frequency, Q, gain: g });
  const chain = (...n) => { n.reduce((a, b) => { a.connect(b); return b; }); return n.at(-1); };
  const shape = fn => new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 1025 }, (_, i) => fn(i / 512 - 1)), oversample: '2x' });

  const pre = gain();
  const eq = BANDS.map(hz => filter('peaking', hz, 1.41));
  const bass = filter('lowshelf', 100);
  const treble = filter('highshelf', 8000);
  const clarity = filter('highshelf', 5000);
  const vocal = filter('peaking', 2600, .8);
  const tone = gain();
  chain(ctx.createMediaElementSource(audio), pre, ...eq, bass, treble, clarity, vocal, tone);
  // 虚拟低音：只取低频，用失真造出谐波，再滤掉本来的低频
  const virtual = gain(0);
  chain(eq[9], filter('lowpass', 110), shape(x => Math.tanh(4 * Math.abs(x)) - .4 * x), filter('highpass', 130), filter('lowpass', 420), virtual, tone);
  // 温暖度：带一点不对称的柔和饱和，按比例和原信号混合
  const dry = gain();
  const warm = gain(0);
  const body = gain();
  chain(tone, dry, body);
  chain(tone, shape(x => Math.tanh(1.7 * x + .12) - Math.tanh(.12)), warm, body);

  // 声场：左右声道各取一部分本侧和对侧
  const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
  const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
  body.connect(split);
  const same = [gain(), gain()];
  const cross = [gain(0), gain(0)];
  const bleed = [gain(0), gain(0)];
  const mid = gain(.5);
  const low = gain(0);
  [0, 1].forEach(ch => {
    split.connect(same[ch], ch).connect(merge, 0, ch);
    split.connect(cross[ch], 1 - ch).connect(merge, 0, ch);
    chain(bleed[ch], filter('lowpass', 700)).connect(merge, 0, ch);
    split.connect(bleed[ch], 1 - ch);
    split.connect(mid, ch);
  });
  // 去人声时把居中的低频补回来，鼓和贝斯不会跟着没了
  const keep = chain(mid, filter('lowpass', 160), low);
  keep.connect(merge, 0, 0);
  keep.connect(merge, 0, 1);

  const wet = gain(0);
  const delay = new DelayNode(ctx, { maxDelayTime: .1 });
  const room = new ConvolverNode(ctx);
  const squeeze = new DynamicsCompressorNode(ctx, { threshold: 0, ratio: 1, knee: 8, attack: .008, release: .18 });
  merge.connect(squeeze);
  chain(merge, delay, room, wet, squeeze);
  const boost = gain();
  chain(squeeze, boost, new DynamicsCompressorNode(ctx, { threshold: -2, ratio: 20, knee: 0, attack: .002, release: .08 }), ctx.destination);

  let hall = '';
  function impulse(size, damp) {
    const key = `${size}/${damp}`;
    if (key === hall) return;
    hall = key;
    const length = Math.round(ctx.sampleRate * (.35 + size * 2.4));
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buffer.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        last += (Math.random() * 2 - 1 - last) * (1 - damp * (.45 + .5 * t));
        d[i] = last * (1 - t) ** 3.4;
      }
    }
    room.buffer = buffer;
  }
  const set = (param, v) => param.setTargetAtTime(v, ctx.currentTime, .03);
  return {
    ctx,
    apply(s) {
      const top = Math.max(0, ...response({ ...s, bass: (s.bass || 0) * .3 }, 80));
      set(pre.gain, 10 ** (-(.85 * top + 2.5 * (s.virtual || 0) + 1.5 * (s.vocal || 0)) / 20));
      eq.forEach((n, i) => set(n.gain, s.eq[i]));
      set(bass.gain, s.bass || 0); set(bass.frequency, s.bassHz || 100);
      set(treble.gain, s.treble || 0); set(treble.frequency, s.trebleHz || 8000);
      set(clarity.gain, (s.clarity || 0) * 6); set(vocal.gain, (s.vocal || 0) * 6);
      set(virtual.gain, (s.virtual || 0) * .5);
      set(warm.gain, (s.warmth || 0) * .6); set(dry.gain, 1 - (s.warmth || 0) * .5);
      const side = s.mono ? 0 : (s.width || 1) + (s.surround || 0) * .7;
      const centre = 1 - (s.removal || 0);
      const feed = (s.crossfeed || 0) * .5;
      for (const ch of [0, 1]) { set(same[ch].gain, (centre + side) / 2); set(cross[ch].gain, (centre - side) / 2); set(bleed[ch].gain, feed); }
      set(low.gain, (s.removal || 0) * .9);
      if (s.reverb) { impulse(s.room ?? .5, s.damp ?? .5); set(delay.delayTime, (s.pre ?? 10) / 1000); }
      set(wet.gain, (s.reverb || 0) * .8);
      set(squeeze.threshold, s.squeeze ? -10 - 26 * s.squeeze : 0);
      set(squeeze.ratio, s.squeeze ? 1.5 + 4.5 * s.squeeze : 1);
      set(boost.gain, 10 ** (5 * (s.squeeze || 0) / 20));
    },
  };
}

/* ---------- 界面 ---------- */
export function mount(box, { en, audio, onPlay }) {
  const $ = q => box.querySelector(q);
  const $$ = q => [...box.querySelectorAll(q)];
  const [line, area] = [$('.eqg__line'), $('.eqg__area')];
  const dots = $$('.eqg__dot');
  const chips = $$('[data-preset]');
  const links = $$('.chain li');
  const name = $('.dsp__name');
  const power = $('[data-power]');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const signed = g => `${g > 0 ? '+' : g < 0 ? '−' : ''}${Math.abs(g).toFixed(1)} dB`;
  let sound = PRESETS.find(x => x.id === box.dataset.start);
  let shown = { eq: sound.eq.map(() => 0), bass: 0, treble: 0 };
  let on = true;
  let rig = null;
  let touched = false;
  let frame = 0;

  function draw(s) {
    const d = path(response(s));
    line.setAttribute('d', d);
    area.setAttribute('d', `${d}L1000 200L0 200Z`);
    dots.forEach((el, i) => { el.style.top = `${gainY(s.eq[i]) * 100}%`; });
    shown = s;
  }
  function morph(to) {
    cancelAnimationFrame(frame);
    const from = shown;
    if (calm.matches) return draw(to);
    let t0 = 0;
    const run = now => {
      t0 ||= now;
      const t = Math.min(1, (now - t0) / 420);
      const k = 1 - (1 - t) ** 3;
      const mix = (a = 0, b = 0) => a + (b - a) * k;
      draw({ ...to, eq: to.eq.map((g, i) => mix(from.eq[i], g)), bass: mix(from.bass, to.bass), treble: mix(from.treble, to.treble) });
      if (t < 1) frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
  }
  function label() {
    const own = !sound.id;
    name.textContent = own ? (en ? 'Custom' : '自定义') : sound.name[+en];
    chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.preset === sound.id)));
    dots.forEach((el, i) => { el.setAttribute('aria-valuenow', sound.eq[i]); el.setAttribute('aria-valuetext', signed(sound.eq[i])); el.firstElementChild.textContent = signed(sound.eq[i]); });
    links.forEach((li, i) => { const v = on && CHAIN[i][2](sound); li.classList.toggle('on', !!v); li.lastElementChild.textContent = v || ''; });
    box.classList.toggle('is-off', !on);
    power.setAttribute('aria-checked', String(on));
  }
  // 没动过这块面板，就不碰正在放的声音
  function hear() {
    if (!touched) return;
    if (!rig) {
      const el = audio();
      if (!el) return;
      rig = engine(el);
    }
    rig.ctx.resume();
    rig.apply(on ? sound : PRESETS[0]);
  }
  function pick(s, quick) {
    sound = s;
    on = touched = true;
    label();
    if (quick) { cancelAnimationFrame(frame); draw(s); } else morph(s);
    hear();
  }
  function setBand(i, g) {
    const v = Math.max(-RANGE, Math.min(RANGE, Math.round(g * 2) / 2));
    if (v === sound.eq[i] && on) return;
    pick({ ...sound, id: '', eq: sound.eq.with(i, v) }, true);
  }

  onPlay(hear);
  $('[data-toggle]').addEventListener('click', () => { touched = true; hear(); });
  for (const c of chips) c.addEventListener('click', () => pick(PRESETS.find(x => x.id === c.dataset.preset)));
  power.addEventListener('click', () => { on = !on; touched = true; label(); morph(on ? sound : { ...PRESETS[0] }); hear(); });
  dots.forEach((el, i) => {
    const plot = el.parentNode;
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      el.focus({ preventScroll: true });
      el.setPointerCapture(e.pointerId);
      const r = plot.getBoundingClientRect();
      const grip = e.clientY - (r.top + gainY(sound.eq[i]) * r.height);
      const move = m => setBand(i, (.5 - (m.clientY - grip - r.top) / r.height) * 2 * RANGE);
      const up = () => { el.removeEventListener('pointermove', move); el.classList.remove('held'); };
      el.classList.add('held');
      el.addEventListener('pointermove', move);
      el.addEventListener('lostpointercapture', up, { once: true });
    });
    el.addEventListener('dblclick', () => setBand(i, 0));
    el.addEventListener('keydown', e => {
      const step = { ArrowUp: .5, ArrowRight: .5, ArrowDown: -.5, ArrowLeft: -.5, PageUp: 3, PageDown: -3 }[e.key];
      if (step) { e.preventDefault(); setBand(i, sound.eq[i] + step); }
      else if (e.key === 'Home') { e.preventDefault(); setBand(i, 0); }
    });
  });

  // 第一次滚到时，曲线从平的长出来
  label();
  draw(shown);
  // 手机上预设是横着滑的，先把选中的那个露出来
  const at = $('[data-preset][aria-pressed="true"]');
  const row = at.closest('ul');
  row.scrollLeft = at.offsetLeft - row.offsetLeft - row.clientWidth / 2 + at.offsetWidth / 2;
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); if (shown !== sound) morph(sound); } }, { rootMargin: '0px 0px -30%' });
  io.observe($('.eqg__plot'));
}
