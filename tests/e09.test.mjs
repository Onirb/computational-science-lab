import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import E09 from '../experiments/e/e09.js';

test('aço B10-16 (cantoneira simples, 128 cm) confere esbeltez 129,29, NBR 8800:2008 e NBR 8800/88', () => {
  const res = E09.computeSteelBuckling({ profileId: 'steel_single', L: 128, K: 1, NdKn: 35.67 });
  assert.ok(Math.abs(res.lambda - 129.2929) < 0.01);
  assert.equal(res.slendernessOk, true);
  assert.equal(res.passes, true);
  assert.ok(res.utilization < 1);

  const expected2008 = (E09.steelChi2008(res.lambda0_2008) * 8.76 * 25) / 1.1;
  const expected1988 = 0.9 * E09.steelRho1988CurveC(res.lambda0_1988) * 8.76 * 25;
  assert.ok(Math.abs(res.NRd2008Kn - expected2008) < 1e-10);
  assert.ok(Math.abs(res.NRd1988Kn - expected1988) < 1e-10);
});

test('cantoneira dupla reduz esbeltez em ~34% e eleva carga crítica de Euler em > 4,5x no mesmo L', () => {
  const s1 = E09.computeSteelBuckling({ profileId: 'steel_single', L: 128, K: 1, NdKn: 35.67 });
  const s2 = E09.computeSteelBuckling({ profileId: 'steel_double', L: 128, K: 1, NdKn: 35.67 });
  const drop = (s1.lambda - s2.lambda) / s1.lambda;
  assert.ok(drop > 0.34 && drop < 0.35);
  assert.ok(s2.NeKn / s1.NeKn > 4.5);
  assert.ok(s2.NRd2008Kn > 3 * s1.NRd2008Kn);
});

test('madeira B9-11 e B17-20 conferem Euler e regimes normativa NBR 7190/97', () => {
  const b9 = E09.computeWoodBuckling({ profileId: 'wood_single', L: 104, K: 1, NdKn: 1232.87 * E09.KG_TO_KN });
  assert.ok(Math.abs(b9.lambda - 90.0666) < 0.05);
  assert.ok(Math.abs(b9.FeKgf - 7052.42) < 1.5);
  assert.equal(b9.regime, 'esbelta');
  assert.equal(b9.slendernessOk, true);

  const b17 = E09.computeWoodBuckling({ profileId: 'wood_single', L: 128, K: 1, NdKn: 1066.88 * E09.KG_TO_KN });
  assert.ok(Math.abs(b17.lambda - 110.851) < 0.05);
  assert.ok(Math.abs(b17.FeKgf - 4655.70) < 1.5);

  const shortBar = E09.computeWoodBuckling({ profileId: 'wood_single', L: 40, K: 1, NdKn: 10 });
  assert.equal(shortBar.regime, 'curta');

  const medBar = E09.computeWoodBuckling({ profileId: 'wood_single', L: 70, K: 1, NdKn: 10 });
  assert.equal(medBar.regime, 'medianamente_esbelta');

  const superBar = E09.computeWoodBuckling({ profileId: 'wood_single', L: 180, K: 1, NdKn: 10 });
  assert.equal(superBar.regime, 'super_esbelta');
  assert.equal(superBar.slendernessOk, false);
  assert.equal(superBar.passes, false);
});

test('auditoria de B9-11 (2017) reproduz erro em sigma_c e Km = 0,5', () => {
  const audit = E09.auditWood2017Bug();
  assert.ok(Math.abs(audit.sigmaCHistoricalBug - 13.20) < 0.3);
  assert.ok(Math.abs(audit.sigmaCCorrect - 20.55) < 0.05);
  assert.ok(Math.abs(audit.utilHistoricalBug - 0.038) < 0.005);
  assert.ok(audit.utilCorrect > 1.8 * audit.utilHistoricalBug);
  assert.ok(audit.utilCorrect < 1);
});

test('curvas normalizadas de resistência são monotônicas não-crescentes com lambda', () => {
  const pts = E09.sampleComparisonCurves(220, 44);
  for (let i = 1; i < pts.length; i++) {
    assert.ok(pts[i].steel2008 <= pts[i - 1].steel2008 + 1e-12);
    assert.ok(pts[i].steel1988 <= pts[i - 1].steel1988 + 1e-12);
    assert.ok(pts[i].woodChampagne <= pts[i - 1].woodChampagne + 1e-4);
  }
});

test('entradas inválidas lançam erros explícitos', () => {
  assert.throws(() => E09.computeBar({ profileId: 'steel_single', L: 0, K: 1, NdKn: 10 }), /positivos/);
  assert.throws(() => E09.computeBar({ profileId: 'steel_single', L: 100, K: 0, NdKn: 10 }), /positivos/);
  assert.throws(() => E09.computeBar({ profileId: 'wood_single', L: 100, K: 1, NdKn: -5 }), /negativa/);
  assert.throws(() => E09.computeBar({ profileId: 'steel_single', L: NaN, K: 1, NdKn: 10 }), /finitos/);
  assert.throws(() => E09.computeBar({ profileId: 'inexistente', L: 100, K: 1, NdKn: 10 }), /desconhecido/);
});

test('E09 · controle de compressão aceita os quatro exemplos em centésimos de kN', () => {
  const html = readFileSync(new URL('../experiments/e/e09.html', import.meta.url), 'utf8');
  const input = html.match(/<input[^>]*id="ndInput"[^>]*>/)[0];
  const attr = key => Number(input.match(new RegExp(key + '="([^"]+)"'))[1]);
  for (const [name, preset] of Object.entries(E09.PRESETS)) {
    const force = Number(preset.NdKn.toFixed(2));
    const steps = (force - attr('min')) / attr('step');
    assert.ok(steps >= 0 && force <= attr('max') && Math.abs(steps - Math.round(steps)) < 1e-8, name);
  }
});
