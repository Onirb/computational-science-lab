import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import c06 from '../experiments/c/c06.js';

test('C06 · pivoteamento parcial preserva precisão para ε pequeno em 2×2 e 3×3', () => {
  const cmp2 = c06.compareElimination({ preset: 'tiny2x2', eps: 1e-7, precision: 'f32' });
  assert.equal(cmp2.withPivot.ok, true);
  assert.ok(cmp2.withPivot.errorInf < 1e-5);
  assert.equal(cmp2.noPivot.ok, true);
  assert.ok(cmp2.noPivot.errorInf > 0.1);

  for (const preset of ['tiny2x2', 'tiny3x3']) {
    for (const precision of ['f32', 'sig4']) {
      const cmp = c06.compareElimination({ preset, eps: 1e-8, precision });
      assert.equal(cmp.withPivot.ok, true);
      assert.ok(cmp.withPivot.errorInf < 1e-3, `${preset}/${precision}: erro com pivô=${cmp.withPivot.errorInf}`);
      assert.ok(
        !cmp.noPivot.ok || cmp.noPivot.errorInf > 0.1,
        `${preset}/${precision}: sem pivô deveria falhar ou perder precisão, deu ok=${cmp.noPivot.ok}, err=${cmp.noPivot.errorInf}`
      );
    }
  }
});

test('C06 · identificação explícita de sistema singular', () => {
  const cmp = c06.compareElimination({ preset: 'singular', eps: 1e-7, precision: 'f32' });
  assert.equal(cmp.noPivot.ok, false);
  assert.equal(cmp.noPivot.singular, true);
  assert.equal(cmp.withPivot.ok, false);
  assert.equal(cmp.withPivot.singular, true);
  assert.match(cmp.withPivot.error, /singular/i);
});

test('C06 · erros explícitos para entradas inválidas', () => {
  assert.throws(() => c06.gaussianElimination([[1, 2]], [1]), /quadrada/);
  assert.throws(() => c06.gaussianElimination([[1, 0], [0, 1]], [1]), /compatíveis/);
  assert.throws(() => c06.compareElimination({ preset: 'tiny2x2', eps: NaN }), /finito/);
  assert.throws(() => c06.compareElimination({ preset: 'tiny2x2', precision: 'f16' }), /Precisão/);
  assert.throws(() => c06.gaussianElimination([[1, 0], [0, 1]], [1, 1], { pivotThreshold: 0.5 }), /limiar/i);
});

test('C06 · auditoria da regra de troca de linhas (limiar 2× falha em escolher o maior pivô)', () => {
  const A = [
    [0.4, 1, 1],
    [1.0, 1, 2],
    [1.9, 1, 1],
  ];
  const b = [2.4, 4.0, 3.9];
  const exact = c06.gaussianElimination(A, b, { pivoting: true, precision: 'f64', pivotThreshold: 1 });
  const hist = c06.gaussianElimination(A, b, { pivoting: true, precision: 'f64', pivotThreshold: 2 });

  assert.equal(exact.ok, true);
  assert.equal(exact.steps[1].kind, 'swap');
  assert.equal(exact.steps[1].swappedWith, 2);

  assert.equal(hist.ok, true);
  assert.equal(hist.steps[1].kind, 'swap');
  assert.equal(hist.steps[1].swappedWith, 1);
});

test('C06 · integração com c06.html', () => {
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(home.includes('href="experiments/c/c06.html"'));
  const html = readFileSync(new URL('../experiments/c/c06.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="c06\.js"><\/script>/);
  assert.match(html, /id="errorCanvas"/);
  assert.match(html, /id="noPivotTable"/);
  assert.match(html, /id="withPivotTable"/);
});
