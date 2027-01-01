import { test } from 'node:test';
import assert from 'node:assert/strict';
import E06 from '../experiments/e/e06.js';

function itemsFromPreset(preset) {
  return E06.DEFAULT_ITEMS.map((it) => ({
    ...it,
    q1: it.q0 * (1 + (preset.dqPct[it.id] || 0) / 100),
    p1: it.p0 * (1 + (preset.dpPct[it.id] || 0) / 100),
  }));
}

test('E06 · fórmula multiplicativa TCU 2622/2013 confere quartis e supera soma linear', () => {
  const bBase = E06.computeBDI(E06.DEFAULT_BDI);
  const expected = (((1 + 0.04 + 0.008 + 0.0127) * 1.0123 * 1.074) / (1 - 0.0665)) - 1;
  assert.ok(Math.abs(bBase.rate - expected) < 1e-12);
  assert.equal(bBase.status, 'faixa_referencia');
  assert.ok(bBase.rate > bBase.additiveRate);

  const bLow = E06.computeBDI({ ac: 0.03, sg: 0.005, r: 0.005, df: 0.005, l: 0.05, i: 0.06 });
  assert.equal(bLow.status, 'abaixo_q1');

  const bHigh = E06.computeBDI(E06.PRESETS.bdi_acima_tcu.bdiActual);
  assert.equal(bHigh.status, 'acima_q3');
});

test('E06 · decomposição fecha ΔCD e ΔPV com resíduo nulo em cenário misto', () => {
  const p = E06.PRESETS.misto;
  const res = E06.analyzeBudgetVariance({
    items: itemsFromPreset(p),
    bdiBase: E06.DEFAULT_BDI,
    bdiActual: p.bdiActual,
  });
  assert.ok(res.closureError < 1e-9, `resíduo: ${res.closureError}`);
  assert.ok(Math.abs(res.effectQ_cd + res.effectP_cd + res.effectQP_cd - res.deltaCD) < 1e-9);
});

test('E06 · variação pura de quantidade isola efeitos de preço e BDI em zero', () => {
  const p = E06.PRESETS.aditivo_quantidades;
  const res = E06.analyzeBudgetVariance({
    items: itemsFromPreset(p),
    bdiBase: E06.DEFAULT_BDI,
    bdiActual: E06.DEFAULT_BDI,
  });
  assert.equal(res.effectP_pv, 0);
  assert.equal(res.effectQP_pv, 0);
  assert.equal(res.effectBDI_pv, 0);
  assert.equal(res.effectCDBDI_pv, 0);
  assert.ok(res.effectQ_pv > 0);
});

test('E06 · variação pura de preço isola efeitos de quantidade e BDI em zero', () => {
  const p = E06.PRESETS.inflacao_estrutura;
  const res = E06.analyzeBudgetVariance({
    items: itemsFromPreset(p),
    bdiBase: E06.DEFAULT_BDI,
    bdiActual: E06.DEFAULT_BDI,
  });
  assert.equal(res.effectQ_pv, 0);
  assert.equal(res.effectQP_pv, 0);
  assert.equal(res.effectBDI_pv, 0);
  assert.equal(res.effectCDBDI_pv, 0);
  assert.ok(res.effectP_pv > 0);
});

test('E06 · variação pura de BDI isola efeitos diretos em zero', () => {
  const p = E06.PRESETS.bdi_acima_tcu;
  const res = E06.analyzeBudgetVariance({
    items: itemsFromPreset(p),
    bdiBase: E06.DEFAULT_BDI,
    bdiActual: p.bdiActual,
  });
  assert.equal(res.effectQ_pv, 0);
  assert.equal(res.effectP_pv, 0);
  assert.equal(res.effectQP_pv, 0);
  assert.equal(res.effectCDBDI_pv, 0);
  assert.ok(res.effectBDI_pv > 0);
});

test('E06 · entradas inválidas lançam erros explícitos', () => {
  assert.throws(() => E06.computeBDI({ ...E06.DEFAULT_BDI, i: 0.96 }), /tributos/);
  assert.throws(() => E06.computeBDI({ ...E06.DEFAULT_BDI, ac: -0.01 }), /negativa/);
  assert.throws(() => E06.computeBDI({ ...E06.DEFAULT_BDI, l: NaN }), /finito/);
  assert.throws(() => E06.validateItems([{ id: 'X', q0: -1, p0: 10, q1: 1, p1: 10 }]), /inválido/);
});
