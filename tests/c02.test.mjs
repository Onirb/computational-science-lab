import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import c02 from '../experiments/c/c02.js';

const close = (a, b, tol = 1e-8) => {
  assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b} (diff=${Math.abs(a - b)})`);
};

test('C02 · gradiente analítico coincide com diferenças finitas centrais', () => {
  for (const scaleX of [0.5, 1, 3]) {
    const pts = c02.scalePoints(scaleX);
    for (const [b, w] of [[0, 0], [1.5, -0.8], [3.2, 1.1]]) {
      const ag = c02.analyticGradient(pts, b, w);
      const fg = c02.finiteDiffGradient(pts, b, w, 1e-6);
      close(ag.db, fg.db, 1e-7);
      close(ag.dw, fg.dw, 1e-7);
    }
  }
});

test('C02 · gradiente no ótimo OLS é nulo e solução escala inversamente com scaleX', () => {
  const ols1 = c02.ordinaryLeastSquares(c02.scalePoints(1));
  const ols3 = c02.ordinaryLeastSquares(c02.scalePoints(3));
  close(ols3.b, ols1.b, 1e-12);
  close(ols3.w, ols1.w / 3, 1e-12);
  close(ols3.loss, ols1.loss, 1e-12);

  const g = c02.analyticGradient(c02.scalePoints(1), ols1.b, ols1.w);
  close(g.db, 0, 1e-12);
  close(g.dw, 0, 1e-12);
});

test('C02 · convergência para α < α_máx e divergência para α ≥ α_máx ou escala alta', () => {
  const conv = c02.runGradientDescent({ scaleX: 1, lr: 0.04, steps: 1000, b0: 0, w0: 0 });
  assert.equal(conv.status, 'converged');
  const lastConv = conv.trajectory[conv.trajectory.length - 1];
  close(lastConv.b, conv.ols.b, 1e-5);
  close(lastConv.w, conv.ols.w, 1e-5);

  const divScale = c02.runGradientDescent({ scaleX: 3, lr: 0.04, steps: 50, b0: 0, w0: 0 });
  assert.ok(divScale.lr >= divScale.hessian.alphaMax);
  assert.equal(divScale.status, 'diverged');
  assert.ok(divScale.trajectory[divScale.trajectory.length - 1].diverged);
});

test('C02 · erros explícitos para entradas inválidas', () => {
  assert.throws(() => c02.runGradientDescent({ scaleX: 0, lr: 0.04, steps: 20 }), /escala/);
  assert.throws(() => c02.runGradientDescent({ scaleX: 1, lr: -0.01, steps: 20 }), /passo/);
  assert.throws(() => c02.runGradientDescent({ scaleX: 1, lr: 0.04, steps: 0 }), /inteiro/);
  assert.throws(() => c02.runGradientDescent({ scaleX: 1, lr: 0.04, steps: 20, b0: NaN, w0: 0 }), /finitos/);
});

test('C02 · integração com c02.html e index.html', () => {
  const c02Html = readFileSync(new URL('../experiments/c/c02.html', import.meta.url), 'utf8');
  assert.match(c02Html, /<script src="c02\.js"><\/script>/);
  assert.match(c02Html, /id="scatterCanvas"/);
  assert.match(c02Html, /id="contourCanvas"/);
  assert.match(c02Html, /id="errorBox"/);

  const homeHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(homeHtml, /href="experiments\/c\/c02\.html"/);
  assert.match(c02Html, /href="..\/..\/index\.html"/);
});
