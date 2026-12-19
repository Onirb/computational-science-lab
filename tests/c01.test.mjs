import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import c01 from '../experiments/c/c01.js';

const close = (a, b, tol = 1e-12) => {
  assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b} (diff=${Math.abs(a - b)})`);
};

test('C01 · f(x) = x³ − 2x em [-2, 2]: integral líquida 0 e área geométrica 4', () => {
  const res = c01.analyticalIntegral('cubic', -2, 2);
  close(res.net, 0);
  close(res.geometric, 4);
  close(res.positive, 2);
  close(res.negative, 2);
  assert.equal(res.inverted, false);

  const cmp = c01.compareMethods('cubic', -2, 2, 6);
  for (const r of cmp.results) {
    assert.equal(r.ok, true, `${r.id} deveria ser válido para n=6`);
    close(r.value, 0);
    close(r.absError, 0);
  }
});

test('C01 · f(x) = x² em [0, 2]: integral 8/3 e exatidão de Simpson 1/3 e 3/8', () => {
  const exact = 8 / 3;
  const res = c01.analyticalIntegral('square', 0, 2);
  close(res.net, exact);
  close(res.geometric, exact);
  close(res.positive, exact);
  close(res.negative, 0);

  const cmp = c01.compareMethods('square', 0, 2, 6);
  const byId = Object.fromEntries(cmp.results.map((r) => [r.id, r]));

  close(byId.simpson13.value, exact);
  close(byId.simpson38.value, exact);
  // Para x², f''(x)=2: E_midpoint = -(b-a)^3*2/(24*n^2) = -16/(24*36)
  close(byId.midpoint.value, exact - 16 / (24 * 36));
  // E_trapezoid = +(b-a)^3*2/(12*n^2) = +16/(12*36)
  close(byId.trapezoid.value, exact + 16 / (12 * 36));
});

test('C01 · inversão de limites troca sinal da integral líquida e preserva área geométrica', () => {
  const fwd = c01.analyticalIntegral('square', 0, 2);
  const inv = c01.analyticalIntegral('square', 2, 0);
  assert.equal(inv.inverted, true);
  close(inv.net, -fwd.net);
  close(inv.geometric, fwd.geometric);

  for (const method of ['midpoint', 'trapezoid', 'simpson13', 'simpson38']) {
    const a = c01.integrate({ fn: 'square', a: 0, b: 2, n: 6, method });
    const b = c01.integrate({ fn: 'square', a: 2, b: 0, n: 6, method });
    close(b.value, -a.value);
  }

  const cubicInv = c01.analyticalIntegral('cubic', 2, -2);
  assert.equal(cubicInv.inverted, true);
  close(cubicInv.net, 0);
  close(cubicInv.geometric, 4);
});

test('C01 · erros explícitos para entradas inválidas e restrições de Simpson', () => {
  assert.throws(() => c01.integrate({ fn: 'unknown', a: 0, b: 2, n: 6, method: 'midpoint' }), /Função desconhecida/);
  assert.throws(() => c01.integrate({ fn: 'square', a: NaN, b: 2, n: 6, method: 'midpoint' }), /finito/);
  assert.throws(() => c01.integrate({ fn: 'square', a: 0, b: Infinity, n: 6, method: 'midpoint' }), /finito/);
  assert.throws(() => c01.integrate({ fn: 'square', a: 0, b: 2, n: 0, method: 'midpoint' }), /inteiro ≥ 1/);
  assert.throws(() => c01.integrate({ fn: 'square', a: 0, b: 2, n: 3.5, method: 'trapezoid' }), /inteiro ≥ 1/);
  assert.throws(() => c01.integrate({ fn: 'square', a: 0, b: 2, n: 5, method: 'simpson13' }), /n par/);
  assert.throws(() => c01.integrate({ fn: 'square', a: 0, b: 2, n: 4, method: 'simpson38' }), /múltiplo de 3/);
  assert.throws(() => c01.integrate({ fn: 'square', a: 0, b: 2, n: 6, method: 'bad' }), /desconhecido/);

  const cmp5 = c01.compareMethods('square', 0, 2, 5);
  const byId = Object.fromEntries(cmp5.results.map((r) => [r.id, r]));
  assert.equal(byId.midpoint.ok, true);
  assert.equal(byId.trapezoid.ok, true);
  assert.equal(byId.simpson13.ok, false);
  assert.match(byId.simpson13.error, /n par/);
  assert.equal(byId.simpson38.ok, false);
  assert.match(byId.simpson38.error, /múltiplo de 3/);
});

test('C01 · integração com c01.html e index.html', () => {
  const c01Html = readFileSync(new URL('../experiments/c/c01.html', import.meta.url), 'utf8');
  assert.match(c01Html, /<script src="c01\.js"><\/script>/);
  assert.match(c01Html, /id="curveCanvas"/);
  assert.match(c01Html, /id="accumCanvas"/);
  assert.match(c01Html, /id="errorBox"/);

  const homeHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(homeHtml, /href="experiments\/c\/c01\.html"/);
  assert.match(c01Html, /href="..\/..\/index\.html"/);
});
