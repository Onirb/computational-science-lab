import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import d02 from '../experiments/d/d02.js';

const close = (a, b, tol = 1e-9) => {
  assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b} (diff=${Math.abs(a - b)})`);
};

test('D02 · conservação de contagens por faixa e recálculo independente de ECE/Brier', () => {
  const res = d02.analyzeCalibration({ scenario: 'overconfident', shift: 0.4, bins: 10, sampleSize: 1000, seed: 102 });
  const sumCounts = res.calibration.bins.reduce((acc, b) => acc + b.count, 0);
  const sumCorrect = res.calibration.bins.reduce((acc, b) => acc + b.correctCount, 0);
  assert.equal(sumCounts, 1000);
  assert.equal(sumCorrect, res.calibration.totalCorrect);

  let expectedEce = 0;
  for (const b of res.calibration.bins) {
    if (b.count > 0) {
      expectedEce += (b.count / 1000) * Math.abs(b.empiricalAccuracy - b.meanConfidence);
    }
  }
  close(res.calibration.ece, expectedEce);
});

test('D02 · cenário calibrado vs superconfiante e degradação sob shift', () => {
  const cal = d02.analyzeCalibration({ scenario: 'calibrated', shift: 0, bins: 10, sampleSize: 4000, seed: 102 });
  const over = d02.analyzeCalibration({ scenario: 'overconfident', shift: 0, bins: 10, sampleSize: 4000, seed: 102 });
  assert.ok(cal.calibration.ece < 0.03, `Esperava ECE < 0.03 no calibrado, veio ${cal.calibration.ece}`);
  assert.ok(over.calibration.ece > 0.06, `Esperava ECE > 0.06 no superconfiante, veio ${over.calibration.ece}`);
  assert.ok(
    over.calibration.highConf.empiricalAccuracy < over.calibration.highConf.meanConfidence - 0.05,
    'Superconfiante com escore >= 0.9 deve acertar menos que a confiança declarada'
  );

  const shifted = d02.analyzeCalibration({ scenario: 'calibrated', shift: 1.8, bins: 10, sampleSize: 4000, seed: 102 });
  assert.ok(shifted.calibration.ece > cal.calibration.ece + 0.1);
  assert.ok(shifted.calibration.highConf.empiricalAccuracy < cal.calibration.highConf.empiricalAccuracy);
});

test('D02 · erros explícitos para entradas inválidas', () => {
  assert.throws(() => d02.simulatePredictions({ scenario: 'bad' }), /desconhecido/);
  assert.throws(() => d02.simulatePredictions({ shift: -0.5 }), /shift/);
  assert.throws(() => d02.simulatePredictions({ sampleSize: 10 }), /entre 50 e 10000/);
  assert.throws(() => d02.computeCalibration([{ score: 1.2, correct: true }]), /em \[0, 1\]/);
});

test('D02 · integração com d02.html', () => {
  const html = readFileSync(new URL('../experiments/d/d02.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="d02\.js"><\/script>/);
  assert.match(html, /id="reliabilityCanvas"/);
  assert.match(html, /id="histCanvas"/);
  assert.match(html, /id="binsBody"/);
});
