import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import c04 from '../experiments/c/c04.js';

const close = (a, b, tol = 1e-9) => {
  assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b} (diff=${Math.abs(a - b)})`);
};

test('C04 · caso circular (e = 0): solução exata E = M com resíduo nulo', () => {
  for (const M of [0, 0.7, 1.5, 4.2]) {
    const cmp = c04.compareKepler({ M, e: 0, tol: 1e-6, maxIter: 50 });
    close(cmp.newton.E, M, 1e-12);
    close(cmp.buggy.E, M, 1e-12);
    close(cmp.reference.E, M, 1e-10);
    close(cmp.newton.residual, 0, 1e-12);
  }
});

test('C04 · casos excêntricos até e = 0,9: Newton corrigido coincide com bisseção e bug para na iter. 1', () => {
  for (const e of [0.4056, 0.4313, 0.7, 0.9]) {
    for (const M of [0.5, 1.2, 2.5]) {
      const cmp = c04.compareKepler({ M, e, tol: 1e-10, maxIter: 50 });
      assert.equal(cmp.newton.converged, true);
      close(cmp.newton.E, cmp.reference.E, 1e-9);
      assert.ok(cmp.newton.residual < 1e-10);
      assert.equal(cmp.buggy.iterations, 1);
      assert.equal(cmp.buggy.reportedDelta, 0);
    }
  }
  const severe = c04.compareKepler({ M: 0.1, e: 0.9, tol: 1e-6, maxIter: 50, guessMode: 'series' });
  assert.ok(severe.hiddenError > 0.01);
  assert.ok(severe.buggy.residual > 0.01);

  const overshoot = c04.compareKepler({ M: 0.5, e: 0.9, tol: 1e-6, maxIter: 50, guessMode: 'M' });
  assert.ok(overshoot.hiddenError > 0.5);
  assert.ok(overshoot.buggy.residual > 0.5);
});

test('C04 · erros explícitos para entradas inválidas', () => {
  assert.throws(() => c04.solveNewtonCorrect({ M: 1, e: 1 }), /excentricidade/);
  assert.throws(() => c04.solveNewtonCorrect({ M: 1, e: -0.1 }), /excentricidade/);
  assert.throws(() => c04.solveNewtonCorrect({ M: NaN, e: 0.5 }), /finito/);
  assert.throws(() => c04.solveNewtonCorrect({ M: 1, e: 0.5, tol: 0 }), /tolerância/);
  assert.throws(() => c04.solveNewtonCorrect({ M: 1, e: 0.5, maxIter: 0 }), /iterações/);
});

test('C04 · integração com c04.html e index.html', () => {
  const html = readFileSync(new URL('../experiments/c/c04.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="c04\.js"><\/script>/);
  assert.match(html, /id="tangentCanvas"/);
  assert.match(html, /id="convCanvas"/);
  assert.match(html, /id="errorBox"/);
  assert.ok(html.includes('href="../../index.html"'));
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(home.includes('href="experiments/c/c04.html"'));
});

test('C04 · limite de uma iteração pode encerrar Newton sem convergência', () => {
  const result = c04.solveNewtonCorrect({ M: 0.1, e: 0.9, maxIter: 1, tol: 1e-6 });
  assert.equal(result.iterations, 1);
  assert.equal(result.converged, false);
  assert.ok(result.residual > 1e-6);
});
