import assert from 'node:assert/strict';
import test from 'node:test';
import { BANDS, CHAIN, PRESETS, RANGE, path, response } from '../../assets/js/dsp.mjs';

const by = id => PRESETS.find(x => x.id === id);
const at = (values, hz) => values[Math.round(Math.log(hz / 20) / Math.log(1000) * (values.length - 1))];

test('预设没有重名，每段增益都在图表范围内', () => {
  assert.equal(new Set(PRESETS.map(x => x.id)).size, PRESETS.length);
  for (const { id, eq, name } of PRESETS) {
    assert.equal(eq.length, BANDS.length, id);
    assert.ok(eq.every(g => Math.abs(g) <= RANGE), id);
    assert.ok(name[0] && name[1], id);
  }
});

test('频响曲线和滤波器的定义一致', () => {
  assert.ok(response(by('flat')).every(v => v === 0));
  // 单独一段的中心频率上，增益就等于设定值
  const one = response({ eq: BANDS.map((_, i) => i === 5 ? 6 : 0) }, 1201);
  assert.ok(Math.abs(at(one, 1000) - 6) < .02);
  // 搁架远离转折点的一侧到达设定值，另一侧不受影响
  const low = response({ eq: BANDS.map(() => 0), bass: 8 }, 1201);
  assert.ok(Math.abs(low[0] - 8) < .4 && Math.abs(low.at(-1)) < .01);
  const high = response({ eq: BANDS.map(() => 0), treble: -3 }, 1201);
  assert.ok(Math.abs(high.at(-1) + 3) < .1 && Math.abs(high[0]) < .01);
});

test('曲线超出范围时停在边界，不会画出图外', () => {
  const ys = [...path([-40, 40]).matchAll(/ ([\d.]+)/g)].map(m => +m[1]);
  assert.deepEqual(ys, [400, 0]);
});

test('处理链只点亮预设用到的环节', () => {
  const lit = id => CHAIN.filter(c => c[2](by(id))).map(c => c[0]);
  assert.deepEqual(lit('flat'), ['防破音']);
  assert.deepEqual(lit('concert_hall'), ['声场宽度', '混响', '防破音']);
  assert.deepEqual(lit('night'), ['低音', '高音', '动态压缩', '防破音']);
});
