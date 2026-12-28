import { test } from 'node:test';
import assert from 'node:assert/strict';
import D07 from '../experiments/d/d07.js';

test('D07 rejeita entradas inválidas explicitamente', () => {
  const { series } = D07.generateThreeSeries();
  assert.throws(() => D07.generateThreeSeries({ sigma: 0 }));
  assert.throws(() => D07.generateThreeSeries({ g: -1 }));
  assert.throws(() => D07.logLikelihood(100, [], { sigma: 0.05 }));
  assert.throws(() => D07.runMetropolisHastings(series, { stepSd: 0 }));
  assert.throws(() => D07.priorDensity(100, 80, 120, 'invalida'));
});

test('D07 verifica normalização das prioris e expõe erro de precedência em Jeffreys 2022', () => {
  const integrate = (type) => {
    const n = 2000;
    const dx = 40 / n;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const v = 80 + (i + 0.5) * dx;
      sum += D07.priorDensity(v, 80, 120, type) * dx;
    }
    return sum;
  };
  assert.ok(Math.abs(integrate('uniform') - 1) < 1e-4);
  assert.ok(Math.abs(integrate('jeffreys') - 1) < 1e-4);
  assert.ok(Math.abs(integrate('jeffreys_buggy_2022') - 1) > 0.5, 'priori defeituosa de 2022 não integra a 1');
});

test('D07 reduz monotonicamente a incerteza (1 → 2 → 3 séries) no cenário estacionário', () => {
  const { series } = D07.generateThreeSeries({ scenario: 'stationary', seed: 2022 });
  const p1 = D07.computeGridPosterior(series.slice(0, 1));
  const p2 = D07.computeGridPosterior(series.slice(0, 2));
  const p3 = D07.computeGridPosterior(series.slice(0, 3));

  assert.ok(p2.sd < p1.sd && p3.sd < p2.sd);
  assert.ok(p2.hpdWidth < p1.hpdWidth && p3.hpdWidth < p2.hpdWidth);
  const ratio = p3.sd / p1.sd;
  assert.ok(ratio > 0.45 && ratio < 0.72, `sd3/sd1 (${ratio}) deve ficar próximo de 1/√3 ≈ 0,577`);
});

test('D07 favorece modelo em movimento M2.2 quando há deslocamento Doppler entre séries', () => {
  const { series } = D07.generateThreeSeries({ scenario: 'moving', seed: 2022 });
  const comp = D07.compareBayesianModels(series);
  assert.ok(comp.logB_22_vs_21 > 20, `ln B_22_21 esperado > 20, obtido ${comp.logB_22_vs_21}`);
  assert.ok(comp.pM22 > 0.9999);
});

test('D07 alinha 3 cadeias MCMC independentes com a grade numérica (R̂ < 1,05)', () => {
  const { series } = D07.generateThreeSeries({ scenario: 'stationary', seed: 2022 });
  const grid = D07.computeGridPosterior(series);
  const diag = D07.runMultiChainDiagnostic(series, {
    nSteps: 6000,
    burnIn: 1000,
    stepSd: 0.12,
    seeds: [101, 202, 303],
    starts: [98.5, 100.0, 101.5],
  });
  assert.ok(diag.rHat < 1.05, `R̂ muito alto: ${diag.rHat}`);
  for (const ch of diag.chains) {
    assert.ok(Math.abs(ch.median - grid.median) < 0.08, `Mediana MCMC ${ch.median} divergiu da grade ${grid.median}`);
  }
});

test('D07 reproduz bug histórico de 2022 (razão MH invertida diverge do pico)', () => {
  const { series } = D07.generateThreeSeries({ scenario: 'stationary', seed: 2022 });
  const grid = D07.computeGridPosterior(series);
  const buggy = D07.runMetropolisHastings(series, {
    nSteps: 3000,
    burnIn: 500,
    startV0: 99.5,
    stepSd: 0.45,
    buggyInvertedRatio: true,
    seed: 101,
  });
  assert.ok(Math.abs(buggy.median - grid.median) > 1.0, 'razão invertida deve afastar a cadeia do pico');
});
