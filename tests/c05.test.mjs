import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import c05 from '../experiments/c/c05.js';

const close = (a, b, tol = 1e-7) => {
  assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b} (diff=${Math.abs(a - b)})`);
};

test('C05 · produto escalar ∇z · u coincide com diferença finita direcional', () => {
  for (const surfaceId of ['hill', 'ridge', 'saddle']) {
    for (const theta of [0, 0.7, 1.9, 3.5, 5.1]) {
      const ev = c05.evaluateDirectional({ surfaceId, x0: 1.2, y0: 0.8, theta });
      close(ev.directionalAnalytic, ev.directionalFiniteDiff, 1e-7);
    }
  }
});

test('C05 · direção do gradiente maximiza subida e tangente à curva de nível anula derivada', () => {
  const base = c05.evaluateDirectional({ surfaceId: 'hill', x0: 1.2, y0: 0.8, theta: 0 });
  const atGrad = c05.evaluateDirectional({ surfaceId: 'hill', x0: 1.2, y0: 0.8, theta: base.grad.angle });
  const atTan = c05.evaluateDirectional({ surfaceId: 'hill', x0: 1.2, y0: 0.8, theta: base.tangentAngle });
  const atDesc = c05.evaluateDirectional({ surfaceId: 'hill', x0: 1.2, y0: 0.8, theta: base.grad.angle + Math.PI });

  close(atGrad.directionalAnalytic, base.grad.norm, 1e-12);
  close(atTan.directionalAnalytic, 0, 1e-12);
  close(atDesc.directionalAnalytic, -base.grad.norm, 1e-12);
});

test('C05 · erros explícitos para entradas inválidas', () => {
  assert.throws(() => c05.evaluateDirectional({ surfaceId: 'unknown', x0: 0, y0: 0, theta: 0 }), /Superfície/);
  assert.throws(() => c05.evaluateDirectional({ surfaceId: 'hill', x0: NaN, y0: 0, theta: 0 }), /finitos/);
  assert.throws(() => c05.evaluateDirectional({ surfaceId: 'hill', x0: 0, y0: 0, theta: Infinity }), /finito/);
});

test('C05 · integração com c05.html', () => {
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(home.includes('href="experiments/c/c05.html"'));
  const html = readFileSync(new URL('../experiments/c/c05.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="c05\.js"><\/script>/);
  assert.match(html, /id="contourCanvas"/);
  assert.match(html, /id="profileCanvas"/);
  assert.match(html, /id="errorBox"/);
});
