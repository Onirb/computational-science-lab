import { test } from 'node:test';
import assert from 'node:assert/strict';
import D08 from '../experiments/d/d08.js';

const BASE_PARAMS = {
  eta1: 3.2,
  eta2: 42.6,
  eta3: 25.0,
  eta4: 0.7,
  jitter: 0.8,
  kernelType: 'qp',
};

test('D08 valida parâmetros inválidos e kernels desconhecidos', () => {
  assert.throws(() => D08.validateGPParams({ ...BASE_PARAMS, eta2: 0 }));
  assert.throws(() => D08.validateGPParams({ ...BASE_PARAMS, jitter: -0.1 }));
  assert.throws(() => D08.validateGPParams({ ...BASE_PARAMS, eta3: NaN }));
  assert.throws(() => D08.validateGPParams({ ...BASE_PARAMS, kernelType: 'matern_invalido' }));
});

test('D08 calcula Cholesky exato (L Lᵀ = A) e erro para matriz não positiva definida', () => {
  const A = [
    [4, 2, -2],
    [2, 10, 4],
    [-2, 4, 9],
  ];
  const L = D08.choleskyDecompose(A);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += L[i][k] * L[j][k];
      assert.ok(Math.abs(s - A[i][j]) < 1e-10);
    }
  }
  assert.throws(() => D08.choleskyDecompose([[1, 2], [2, 1]]));
});

test('D08 decompõe LML exatamente (dataFit + complexity + const) e penaliza η₂ muito curto', () => {
  const { points } = D08.generateSyntheticRVSeries({ n: 56, seed: 41248 });
  const fit = D08.fitAndPredictGP(points, [50, 100], BASE_PARAMS);
  assert.ok(Math.abs(fit.lml - (fit.dataFit + fit.complexity + fit.constTerm)) < 1e-10);

  const sweep = D08.sweepLengthscale(points, BASE_PARAMS, [2, 15, 42.6, 120]);
  const shortPt = sweep[0];
  const truePt = sweep[2];
  assert.ok(shortPt.dataFit >= truePt.dataFit - 1e-6, 'η₂ curto aumenta ajuste de treino');
  assert.ok(shortPt.complexity < truePt.complexity, 'η₂ curto sofre maior penalidade de complexidade');
});

test('D08 supera baseline de ruído branco em bloco temporal reservado sem vazamento', () => {
  const { points } = D08.generateSyntheticRVSeries({ n: 64, seed: 41248 });
  const ho = D08.evaluateBlockHoldout(points, 240, 275, BASE_PARAMS);
  assert.ok(ho.holdoutCount > 0 && ho.trainCount > 10);
  for (const pt of ho.trainPoints) {
    assert.ok(pt.time < 240 || pt.time > 275, 'zero pontos do bloco no treino');
  }
  assert.ok(ho.gpNll < ho.whiteNll, `GP NLL (${ho.gpNll}) deve superar branco (${ho.whiteNll})`);
  assert.ok(ho.gpRmse < ho.whiteRmse, `GP RMSE (${ho.gpRmse}) deve superar branco (${ho.whiteRmse})`);
});

test('D08 recupera sinal planetário injetado via GLS e mostra absorção quando η₂ é curto', () => {
  const planet = { K: 4.0, P: 14, phi: 0.4 };
  const { points } = D08.generateSyntheticRVSeries({ n: 64, seed: 41248, injectedPlanet: planet });
  const recTrue = D08.testSignalRecovery(points, planet, BASE_PARAMS);
  assert.ok(recTrue.recoveryError < 1.2, `Erro de recuperação alto: ${recTrue.recoveryError}`);
  assert.ok(recTrue.deltaLml > 0, `ΔLML deve favorecer GP+planeta: ${recTrue.deltaLml}`);

  const recShort = D08.testSignalRecovery(points, planet, { ...BASE_PARAMS, eta2: 2.0 });
  assert.ok(recShort.absorbedFraction > recTrue.absorbedFraction, 'η₂ curto deve absorver mais sinal nos resíduos');
});

test('D08 reproduz auditoria do notebook de 2022 (s² desacoplado da LML)', () => {
  const { points } = D08.generateSyntheticRVSeries({ n: 40, seed: 41248 });
  const audit = D08.auditNotebook2022Kernel(points, BASE_PARAMS);
  assert.equal(audit.bugDeltaLml, 0, 'kernel histórico sem s² produz LML idêntico');
  assert.ok(audit.correctDeltaLml > 1.0, 'kernel corrigido responde ao jitter s²');
});
