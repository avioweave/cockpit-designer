import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EXTRA_GAUGES } from '../src/gauges/index.js';
import { GAUGES, gaugeList, searchGauges, CATEGORY_ORDER } from '../app/catalog.js';
import { demoState, levelState, rangesFor } from '../app/sim.js';
import { fakeContext, textsOf } from './fake-canvas.mjs';

const dir = fileURLToPath(new URL('../src/gauges/', import.meta.url));

test('one file per extra gauge, named after its type, all exported', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'index.js').map((f) => f.replace(/\.js$/, '')).sort();
  assert.deepEqual(EXTRA_GAUGES.map((g) => g.type).sort(), files);
  assert.ok(EXTRA_GAUGES.length >= 30);
});

for (const g of EXTRA_GAUGES) {
  test(`gauge ${g.type}: follows the cockpit library contract and draws safely`, () => {
    assert.equal(typeof g.type, 'string');
    assert.ok(g.title && typeof g.title === 'string');
    assert.ok(Array.isArray(g.reads) && g.reads.length);
    assert.ok(g.about && g.about.length >= 80, 'a plain-language about');
    assert.ok(g.options && typeof g.options === 'object');
    assert.equal(typeof g.draw, 'function');
    assert.ok(CATEGORY_ORDER.includes(g.category), `category ${g.category}`);
    for (const k of Object.keys(g.demo || {})) assert.ok(g.reads.includes(k), `demo field ${k} is one it reads`);
    assert.equal(GAUGES[g.type], g, 'registered with drawGauge');
    for (const state of [{}, { [g.reads[0]]: NaN }, Object.fromEntries(g.reads.map((r) => [r, 1e9])), Object.fromEntries(g.reads.map((r) => [r, -1e9])), levelState(0.5, [g])]) {
      for (const [w, h] of [[200, 200], [40, 40], [300, 150]]) {
        const ctx = fakeContext();
        g.draw(ctx, w, h, state, g.options);
        assert.equal(ctx.depth, 0, 'save/restore balanced');
        assert.ok(ctx.calls.length > 10, 'drew something');
        for (const s of textsOf(ctx)) assert.ok(!/NaN|undefined|Infinity/.test(s), `no "${s}" on the dial`);
      }
    }
    const src = readFileSync(`${dir}${g.type}.js`, 'utf8');
    assert.match(src, new RegExp(`^// ${g.type}\\.js - `), 'file starts with a one-line description');
    assert.ok(!/\b(colour|metre|centre|grey)\b/i.test(src), 'US spelling');
  });
}

test('the palette lists every gauge, grouped, and search needs every word', () => {
  const list = gaugeList();
  assert.equal(list.length, Object.keys(GAUGES).length);
  const cats = list.map((g) => CATEGORY_ORDER.indexOf(g.category));
  assert.deepEqual(cats, [...cats].sort((a, b) => a - b), 'grouped in category order');
  assert.ok(list.some((g) => g.library && g.type === 'attitude'));
  assert.equal(searchGauges('boiler')[0].type, 'boiler-pressure');
  assert.ok(searchGauges('trailer brake').some((g) => g.type === 'trailer-brake'));
  assert.deepEqual(searchGauges('reindeer zzz'), []);
});

test('demo numbers are finite and stay inside their ranges', () => {
  const gauges = Object.values(GAUGES);
  const ranges = rangesFor(gauges);
  for (const t of [0, 1.3, 17, 600]) {
    const s = demoState(t, gauges);
    for (const [k, spec] of Object.entries(ranges)) {
      assert.ok(Number.isFinite(s[k]), `${k} at ${t}`);
      if (Array.isArray(spec)) assert.ok(s[k] >= spec[0] - 1e-9 && s[k] <= spec[1] + 1e-9, `${k} in range`);
      if (Array.isArray(spec) && spec[2] === 'int') assert.equal(s[k], Math.round(s[k]));
    }
  }
  assert.equal(levelState(0, gauges).notch, 0);
  assert.equal(levelState(1, gauges).notch, 8);
});
