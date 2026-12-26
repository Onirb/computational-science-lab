import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import d01 from '../experiments/d/d01.js';

const close = (a, b, tol = 1e-9) => {
  assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b} (diff=${Math.abs(a - b)})`);
};

test('D01 · geração determinística e soma da amostra manual de 10 casos', () => {
  const a1 = d01.analyzePolicy({ seed: 42, threshold: 0.75, errorCost: 20, reviewCost: 3, reviewAccuracy: 1 });
  const a2 = d01.analyzePolicy({ seed: 42, threshold: 0.75, errorCost: 20, reviewCost: 3, reviewAccuracy: 1 });
  assert.deepEqual(a1.sampleRows, a2.sampleRows);
  assert.equal(a1.dataset.validation.length, 200);
  assert.equal(a1.dataset.test.length, 200);
  assert.equal(a1.sampleRows.length, 10);

  const manualSum = a1.sampleRows.reduce((acc, r) => acc + r.individualCost, 0);
  const direct10 = d01.evaluateThreshold(a1.dataset.sample10, {
    threshold: 0.75,
    errorCost: 20,
    reviewCost: 3,
    reviewAccuracy: 1,
  });
  close(manualSum, direct10.totalCost);
});

test('D01 · extremos de limiar e efeito de revisão imperfeita', () => {
  const ds = d01.generateDataset({ seed: 42 });
  const allAuto = d01.evaluateThreshold(ds.test, { threshold: 0, errorCost: 20, reviewCost: 3, reviewAccuracy: 1 });
  assert.equal(allAuto.autoRate, 1);
  assert.equal(allAuto.reviewCount, 0);

  const perfectRev = d01.evaluateThreshold(ds.test, { threshold: 0.9, errorCost: 20, reviewCost: 3, reviewAccuracy: 1 });
  const imperfectRev = d01.evaluateThreshold(ds.test, { threshold: 0.9, errorCost: 20, reviewCost: 3, reviewAccuracy: 0.8 });
  assert.ok(imperfectRev.escapedErrors > perfectRev.escapedErrors);
  assert.ok(imperfectRev.totalCost > perfectRev.totalCost);
});

test('D01 · escolha ótima na validação responde à razão entre custo de erro e revisão', () => {
  const ds = d01.generateDataset({ seed: 42 });
  const errHeavy = d01.findOptimalThreshold(ds.validation, { errorCost: 50, reviewCost: 2, reviewAccuracy: 1 });
  const revHeavy = d01.findOptimalThreshold(ds.validation, { errorCost: 4, reviewCost: 12, reviewAccuracy: 1 });
  assert.ok(errHeavy.bestThreshold >= 0.65, `Esperava τ* alto, veio ${errHeavy.bestThreshold}`);
  assert.equal(revHeavy.bestThreshold, 0);
});

test('D01 · erros explícitos para entradas inválidas', () => {
  const ds = d01.generateDataset({ seed: 42 });
  assert.throws(() => d01.evaluateThreshold(ds.test, { threshold: 1.5 }), /entre 0 e 1/);
  assert.throws(() => d01.evaluateThreshold(ds.test, { errorCost: -1 }), /finito/);
  assert.throws(() => d01.evaluateThreshold(ds.test, { reviewAccuracy: 1.2 }), /entre 0 e 1/);
  assert.throws(() => d01.generateDataset({ seed: 1, nVal: 5 }), /válidos/);
});

test('D01 · integração com d01.html', () => {
  const html = readFileSync(new URL('../experiments/d/d01.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="d01\.js"><\/script>/);
  assert.match(html, /id="recordsCanvas"/);
  assert.match(html, /id="costCanvas"/);
  assert.match(html, /id="sampleBody"/);
});
