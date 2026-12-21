import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import c03 from '../experiments/c/c03.js';

const close = (a, b, tol = 1e-10) => {
  assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b} (diff=${Math.abs(a - b)})`);
};

test('C03 · com x = cos(t), y = sen(t) e L = x² + y², parcelas têm sinais opostos e dL/dt = 0', () => {
  for (const t of [0.2, 0.7854, 1.2, 2.5, 4.1, 5.7]) {
    const res = c03.evaluateChainRule({ mode: 'circle', t, wx: 1, wy: 1 });
    close(res.L, 1);
    close(res.contribX, -res.contribY);
    close(res.total, 0);
    close(res.total, res.finiteDiffTotal, 1e-7);
  }
});

test('C03 · ao mudar o peso de y², derivada total iguala (wy − 1)·sen(2t) e bate com diferenças finitas', () => {
  for (const wy of [0.4, 2.5, 3.0]) {
    for (const t of [0.5, 1.1, 2.3, 4.8]) {
      const res = c03.evaluateChainRule({ mode: 'circle', t, wx: 1, wy });
      close(res.total, (wy - 1) * Math.sin(2 * t), 1e-12);
      close(res.total, res.finiteDiffTotal, 1e-7);
    }
  }
});

test('C03 · erros explícitos para entradas inválidas', () => {
  assert.throws(() => c03.evaluateChainRule({ mode: 'invalid', t: 0, wy: 1 }), /Trajetória desconhecida/);
  assert.throws(() => c03.evaluateChainRule({ mode: 'circle', t: NaN, wy: 1 }), /finito/);
  assert.throws(() => c03.evaluateChainRule({ mode: 'circle', t: 1, wy: Infinity }), /finito/);
});

test('C03 · integração com c03.html e index.html', () => {
  const c03Html = readFileSync(new URL('../experiments/c/c03.html', import.meta.url), 'utf8');
  assert.match(c03Html, /<script src="c03\.js"><\/script>/);
  assert.match(c03Html, /id="planeCanvas"/);
  assert.match(c03Html, /id="derivCanvas"/);
  assert.match(c03Html, /id="errorBox"/);
  assert.ok(c03Html.includes('href="../../index.html"'));

  const homeHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(homeHtml, /href="experiments\/c\/c03\.html"/);
});
