import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import c08 from '../experiments/c/c08.js';

const close = (a, b, tol = 1e-8) => {
  assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b} (diff=${Math.abs(a - b)})`);
};

test('C08 · Kepler circular (e = 0) e excêntrica (e = 0,7): todos convergem à mesma raiz', () => {
  const circ = c08.compareRootFinders({ caseId: 'kepler_circ', a: 0, b: 3, x0: 0.2, x1: 0.8, e: 0, M: 1.5, tol: 1e-8, maxEval: 60 });
  for (const r of [circ.bisection, circ.secant, circ.newton]) {
    assert.equal(r.converged, true, `${r.id} falhou no caso circular`);
    close(r.root, 1.5);
    assert.ok(r.residual <= 1e-8);
  }

  const ecc = c08.compareRootFinders({ caseId: 'kepler_ecc', a: 0, b: 3.2, x0: 0.2, x1: 0.6, e: 0.7, M: 1.2, tol: 1e-8, maxEval: 60 });
  for (const r of [ecc.bisection, ecc.secant, ecc.newton]) {
    assert.equal(r.converged, true, `${r.id} falhou em Kepler excêntrica`);
    close(r.root, ecc.bisection.root, 1e-7);
    assert.ok(r.residual <= 1e-8);
  }
});

test('C08 · casos em que bisseção vence Newton (ciclo, divergência e derivada nula)', () => {
  const cycle = c08.compareRootFinders({ caseId: 'cycle_cubic', a: -2.5, b: 0, x0: 0, x1: 0.5, tol: 1e-8, maxEval: 50 });
  assert.equal(cycle.bisection.converged, true);
  assert.equal(cycle.newton.converged, false);
  assert.equal(cycle.newton.status, 'max_eval');

  const div = c08.compareRootFinders({ caseId: 'arctan', a: -2, b: 3, x0: 1.5, x1: 2.0, tol: 1e-8, maxEval: 50 });
  assert.equal(div.bisection.converged, true);
  assert.equal(div.newton.converged, false);

  const zderiv = c08.compareRootFinders({ caseId: 'zero_deriv', a: 0, b: 2, x0: 0, x1: 0.5, tol: 1e-8, maxEval: 50 });
  assert.equal(zderiv.bisection.converged, true);
  assert.equal(zderiv.newton.converged, false);
  assert.equal(zderiv.newton.status, 'zero_derivative');
});

test('C08 · erros explícitos para entradas inválidas, sem mudança de sinal e denominador nulo', () => {
  const noSign = c08.compareRootFinders({ caseId: 'zero_deriv', a: 1.2, b: 2.5, x0: 1.2, x1: 2.0, tol: 1e-8, maxEval: 40 });
  assert.equal(noSign.bisection.converged, false);
  assert.equal(noSign.bisection.status, 'no_sign_change');
  assert.match(noSign.bisection.error, /mudança de sinal/);

  const zeroDen = c08.compareRootFinders({ caseId: 'zero_deriv', a: -2, b: 2, x0: -1.5, x1: 1.5, tol: 1e-8, maxEval: 40 });
  assert.equal(zeroDen.secant.converged, false);
  assert.equal(zeroDen.secant.status, 'zero_denominator');

  assert.throws(() => c08.compareRootFinders({ caseId: 'bad' }), /desconhecido/);
  assert.throws(() => c08.compareRootFinders({ caseId: 'arctan', a: 2, b: 1, x0: 0, x1: 1 }), /a < b/);
  assert.throws(() => c08.compareRootFinders({ caseId: 'arctan', a: NaN, b: 1, x0: 0, x1: 1 }), /finito/);
});

test('C08 · auditoria de secante de 2014 (divf congelado, divisão após guarda e recusa sem troca de sinal)', () => {
  const fQuad = (x) => x * x - 1;
  const rejected = c08.runSecantHistorical2014(fQuad, { a: 1.5, b: 2.0, tol: 1e-8, maxEval: 40 });
  assert.equal(rejected.status, 'rejected_bracket');
  assert.equal(rejected.converged, false);
  const modernQuad = c08.runSecant(fQuad, { x0: 1.5, x1: 2.0, tol: 1e-8, maxEval: 40 });
  assert.equal(modernQuad.converged, true);
  close(modernQuad.root, 1);

  const fPlateau = (x) => (Math.abs(x) < 1e-12 ? -1 : 2);
  const frozenBug = c08.runSecantHistorical2014(fPlateau, { a: 0, b: 1, tol: 1e-8, maxEval: 40 });
  assert.equal(frozenBug.status, 'nan_or_inf');
  assert.equal(frozenBug.guardTriggered, false);
  const modernPlateau = c08.runSecant(fPlateau, { x0: 0, x1: 1, tol: 1e-8, maxEval: 40 });
  assert.equal(modernPlateau.status, 'zero_denominator');

  const fTiny = (x) => (x <= 0 ? -1e-12 : 1e-12);
  const guardBug = c08.runSecantHistorical2014(fTiny, { a: -1, b: 1, tol: 1e-15, maxEval: 20 });
  assert.equal(guardBug.guardTriggered, true);
  assert.equal(guardBug.attemptedDivisionAfterGuard, true);
});

test('C08 · integração com c08.html', () => {
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(home.includes('href="experiments/c/c08.html"'));
  const html = readFileSync(new URL('../experiments/c/c08.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="c08\.js"><\/script>/);
  assert.match(html, /id="rootCanvas"/);
  assert.match(html, /id="residualCanvas"/);
  assert.match(html, /id="errorBox"/);
});
