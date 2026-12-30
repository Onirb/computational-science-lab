import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import E02 from '../experiments/e/e02.js';

test('retângulo uniforme tem resultante wL, centroide L/2 e M_máx pontual 2x maior que o distribuído', () => {
  const res = E02.computeTrapezoidalLoad({ L: 6, wA: 10, wB: 10 });
  assert.equal(res.resultant, 60);
  assert.ok(Math.abs(res.xBar - 3) < 1e-12);
  assert.ok(Math.abs(res.xBarFraction - 0.5) < 1e-12);
  assert.ok(Math.abs(res.rA - 30) < 1e-12);
  assert.ok(Math.abs(res.rB - 30) < 1e-12);
  assert.ok(Math.abs(res.maxMomentDist - 45) < 1e-12); // wL^2 / 8 = 10*36/8 = 45
  assert.ok(Math.abs(res.maxMomentEquiv - 90) < 1e-12); // wL^2 / 4 = 90
  assert.ok(Math.abs(res.momentRatio - 2) < 1e-12);
});

test('triângulo à direita tem centroide em 2L/3 (L/3 do lado mais carregado) e razão sqrt(3)', () => {
  const res = E02.computeTrapezoidalLoad({ L: 6, wA: 0, wB: 12 });
  assert.equal(res.resultant, 36);
  assert.ok(Math.abs(res.xBar - 4) < 1e-12);
  assert.ok(Math.abs(res.distFromHeavyEnd - 2) < 1e-12);
  assert.ok(Math.abs(res.rA - 12) < 1e-12);
  assert.ok(Math.abs(res.rB - 24) < 1e-12);
  const expectedXMax = 6 / Math.sqrt(3);
  const expectedMMax = (12 * 36) / (9 * Math.sqrt(3));
  assert.ok(Math.abs(res.xMaxMomentDist - expectedXMax) < 1e-10);
  assert.ok(Math.abs(res.maxMomentDist - expectedMMax) < 1e-10);
  assert.ok(Math.abs(res.momentRatio - Math.sqrt(3)) < 1e-10);
});

test('triângulo à esquerda concentra em L/3 e mantém R_A = 2 R_B', () => {
  const res = E02.computeTrapezoidalLoad({ L: 9, wA: 15, wB: 0 });
  assert.ok(Math.abs(res.resultant - 67.5) < 1e-12);
  assert.ok(Math.abs(res.xBar - 3) < 1e-12);
  assert.ok(Math.abs(res.distFromHeavyEnd - 3) < 1e-12);
  assert.ok(Math.abs(res.rA - 2 * res.rB) < 1e-12);
});

test('trapézio preserva equivalência externa, condições de contorno e bate com Simpson 1/3', () => {
  const params = { L: 8, wA: 4, wB: 12 };
  const res = E02.computeTrapezoidalLoad(params);
  assert.ok(Math.abs(res.rA - res.rAEquiv) < 1e-12);
  assert.ok(Math.abs(res.rB - res.rBEquiv) < 1e-12);
  assert.ok(Math.abs(res.rA + res.rB - res.resultant) < 1e-12);
  assert.ok(res.maxMomentEquiv > res.maxMomentDist);
  assert.ok(res.resultantDiff < 1e-10);
  assert.ok(res.xBarDiff < 1e-10);

  const at0 = E02.evaluateInternalForces(params, 0);
  const atL = E02.evaluateInternalForces(params, 8);
  assert.ok(Math.abs(at0.momentDist) < 1e-12);
  assert.ok(Math.abs(atL.momentDist) < 1e-12);
  assert.ok(Math.abs(at0.shearDist - res.rA) < 1e-12);
  assert.ok(Math.abs(atL.shearDist + res.rB) < 1e-12);

  const samples = E02.sampleBeamDiagrams(params, 80);
  assert.ok(samples.some((s) => Math.abs(s.x - res.xBar) < 1e-12));
  assert.ok(samples.some((s) => Math.abs(s.x - res.xMaxMomentDist) < 1e-12));
});

test('morphUniformToTriangle opera nos modos pico fixo e resultante constante', () => {
  const m0 = E02.morphUniformToTriangle(0, 10, false);
  const m1 = E02.morphUniformToTriangle(1, 10, false);
  assert.ok(Math.abs(E02.computeTrapezoidalLoad({ L: 6, ...m0 }).xBarFraction - 0.5) < 1e-12);
  assert.ok(Math.abs(E02.computeTrapezoidalLoad({ L: 6, ...m1 }).xBarFraction - 2 / 3) < 1e-12);

  const expectedR = 60;
  for (const m of [0, 0.25, 0.5, 0.75, 1]) {
    const loads = E02.morphUniformToTriangle(m, 10, true);
    const res = E02.computeTrapezoidalLoad({ L: 6, ...loads });
    assert.ok(Math.abs(res.resultant - expectedR) < 1e-12);
  }
});

test('entradas inválidas lançam erros explícitos', () => {
  assert.throws(() => E02.computeTrapezoidalLoad({ L: 0, wA: 10, wB: 10 }), /positivo/);
  assert.throws(() => E02.computeTrapezoidalLoad({ L: 6, wA: -1, wB: 10 }), /negativas/);
  assert.throws(() => E02.computeTrapezoidalLoad({ L: 6, wA: 0, wB: 0 }), /wA \+ wB > 0/);
  assert.throws(() => E02.computeTrapezoidalLoad({ L: NaN, wA: 10, wB: 10 }), /finitos/);
  assert.throws(() => E02.morphUniformToTriangle(1.2, 10, false), /\[0, 1\]/);
  assert.throws(() => E02.evaluateInternalForces({ L: 6, wA: 10, wB: 10 }, 7), /\[0, L\]/);
});

test('E02 complexo · escada 2017 reproduz R_A, R_B e M_máx do memorial de Concreto II', () => {
  const cfg = E02.COMPLEX_PRESETS.escada_2017;
  const sol = E02.solveComplexBeam(cfg);
  assert.ok(Math.abs(sol.rA - 14.85742123) < 1e-4, `rA inesperado: ${sol.rA}`);
  assert.ok(Math.abs(sol.rB - 17.88207877) < 1e-4, `rB inesperado: ${sol.rB}`);
  assert.ok(Math.abs(sol.maxMomentPos - 15.629) < 0.02, `M_max inesperado: ${sol.maxMomentPos}`);
  assert.ok(sol.equivMaxMoment > 29.5 && sol.equivMaxMoment < 29.8, `equiv inesperado: ${sol.equivMaxMoment}`);
  assert.ok(sol.eqForceResidual < 1e-10);
  assert.ok(sol.eqMomentResidual < 1e-10);
});

test('E02 complexo · mista verifica saltos exatos −P em V(x) e +M₀ em M(x)', () => {
  const cfg = E02.COMPLEX_PRESETS.mista_pontual_momento;
  const sol = E02.solveComplexBeam(cfg);
  const vLeft = E02.evaluateComplexPoint(cfg, cfg.pointX, 'left').V;
  const vRight = E02.evaluateComplexPoint(cfg, cfg.pointX, 'right').V;
  assert.ok(Math.abs((vRight - vLeft) + cfg.pointP) < 1e-9, `Salto em V: ${vRight - vLeft}`);

  const mLeft = E02.evaluateComplexPoint(cfg, cfg.momentX, 'left').M;
  const mRight = E02.evaluateComplexPoint(cfg, cfg.momentX, 'right').M;
  assert.ok(Math.abs((mRight - mLeft) - cfg.momentM0) < 1e-9, `Salto em M: ${mRight - mLeft}`);
  assert.ok(sol.eqForceResidual < 1e-10);
  assert.ok(sol.eqMomentResidual < 1e-10);
});

test('E02 complexo · balanço gera M(x_B) = −39,96 kN·m e ponto de inflexão no vão', () => {
  const cfg = E02.COMPLEX_PRESETS.balanco_rm;
  const sol = E02.solveComplexBeam(cfg);
  const atB = E02.evaluateComplexPoint(cfg, cfg.xB, 'left');
  assert.ok(Math.abs(atB.M + 39.96) < 1e-6, `M(xB) inesperado: ${atB.M}`);
  assert.ok(sol.maxMomentPos > 0);
  assert.ok(sol.inflectionX !== null && sol.inflectionX > 0 && sol.inflectionX < cfg.xB);
  const atInf = E02.evaluateComplexPoint(cfg, sol.inflectionX, 'right');
  assert.ok(Math.abs(atInf.M) < 0.25, `M(inflection) inesperado: ${atInf.M}`);
});

test('E02 complexo · carga parabólica simétrica fecha resultante exata de 128 kN', () => {
  const cfg = E02.COMPLEX_PRESETS.parabolica_arco;
  const sol = E02.solveComplexBeam(cfg);
  assert.ok(Math.abs(sol.totalVertical - 128) < 1e-9, `resultante: ${sol.totalVertical}`);
  assert.ok(Math.abs(sol.rA - 64) < 1e-9);
  assert.ok(Math.abs(sol.rB - 64) < 1e-9);
  assert.ok(sol.eqForceResidual < 1e-10);
  assert.ok(sol.eqMomentResidual < 1e-10);
});

test('E02 complexo · entradas inválidas lançam erros explícitos', () => {
  const base = E02.COMPLEX_PRESETS.mista_pontual_momento;
  assert.throws(() => E02.solveComplexBeam({ ...base, xB: 0 }), /x_B/);
  assert.throws(() => E02.solveComplexBeam({ ...base, xB: 9 }), /x_B/);
  assert.throws(() => E02.solveComplexBeam({ ...base, profile: 'unknown' }), /Perfil/);
  assert.throws(() => E02.solveComplexBeam({ ...base, pointP: -5 }), /negativas/);
  assert.throws(() => E02.solveComplexBeam({ ...base, wA: 0, wB: 0, pointP: 0, momentM0: 0 }), /ao menos uma ação/);
});

test('E02 · controles representam as cargas dos exemplos sem arredondamento', () => {
  const html = readFileSync(new URL('../experiments/e/e02.html', import.meta.url), 'utf8');
  for (const key of ['wA', 'wB']) {
    const input = html.match(new RegExp('<input[^>]*id="' + key + 'Input"[^>]*>'))[0];
    const attr = name => Number(input.match(new RegExp(name + '="([^"]+)"'))[1]);
    for (const cfg of Object.values(E02.COMPLEX_PRESETS)) {
      const steps = (cfg[key] - attr('min')) / attr('step');
      assert.ok(steps >= 0 && cfg[key] <= attr('max') && Math.abs(steps - Math.round(steps)) < 1e-8, cfg.id + ' ' + key);
    }
  }
});
