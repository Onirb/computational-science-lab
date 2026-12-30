import { test } from 'node:test';
import assert from 'node:assert/strict';
import E01 from '../experiments/e/e01.js';

test('E01 · auditoria confirma 1.030 registros, 428 misturas únicas e zero vazamento no GroupKFold', () => {
  const ds = E01.getDatasetSummary();
  assert.equal(ds.rows, 1030);
  assert.equal(ds.distinctMixes, 428);
  assert.ok(ds.sharedMixPct > 75);
  assert.equal(ds.maxGroupOverlapGroupCV, 0);
  assert.ok(ds.meanGroupOverlapRandomCVPct > 50);
});

test('E01 · 5 modelos presentes com média em R²≈0 e floresta aleatória com menor RMSE em ambas as divisões', () => {
  const cmp = E01.getModelComparison();
  assert.equal(cmp.length, 5);
  const meanRow = cmp.find((r) => r.id === 'mean');
  assert.ok(Math.abs(meanRow.random.r2) < 0.05);
  assert.ok(Math.abs(meanRow.group.r2) < 0.05);

  const rfRow = cmp.find((r) => r.id === 'rf');
  assert.equal(rfRow.rankRandom, 1);
  assert.equal(rfRow.rankGroup, 1);
});

test('E01 · vazamento por mistura penaliza muito mais modelos de árvore (>15%) que lineares (<5%)', () => {
  const cmp = E01.getModelComparison();
  const byId = Object.fromEntries(cmp.map((r) => [r.id, r]));
  assert.ok(byId.tree.rmseInflationPct > 15);
  assert.ok(byId.rf.rmseInflationPct > 15);
  assert.ok(byId.ols.rmseInflationPct < 5);
  assert.ok(byId.ols_log.rmseInflationPct < 5);
});

test('E01 · inversão de ranking: CART vence OLS+ln no aleatório, mas perde na divisão agrupada', () => {
  const cmp = E01.getModelComparison();
  const byId = Object.fromEntries(cmp.map((r) => [r.id, r]));
  assert.ok(byId.tree.random.rmse < byId.ols_log.random.rmse);
  assert.ok(byId.tree.group.rmse > byId.ols_log.group.rmse);
});

test('E01 · faixa de alta resistência (≥ 60 MPa) apresenta RMSE agrupado muito maior que a média geral', () => {
  const cmp = E01.getModelComparison();
  const byId = Object.fromEntries(cmp.map((r) => [r.id, r]));
  assert.ok(byId.rf.group.rmseHigh > byId.rf.group.rmse * 1.5);
  assert.ok(byId.tree.group.rmseHigh > byId.tree.group.rmse * 1.5);
});

test('E01 · filtros conservam contagem total (1.030) e rejeitam entradas inválidas', () => {
  const ageTotal = ['d_1_7', 'd_14_28', 'd_56_90', 'd_100p'].reduce(
    (s, b) => s + E01.filterPredictions({ model: 'rf', split: 'group', ageBucket: b }).count,
    0
  );
  const strTotal = ['low', 'mid', 'high'].reduce(
    (s, b) => s + E01.filterPredictions({ model: 'rf', split: 'group', strengthBucket: b }).count,
    0
  );
  assert.equal(ageTotal, 1030);
  assert.equal(strTotal, 1030);

  assert.throws(() => E01.validateFilter({ model: 'invalido' }), /Modelo/);
  assert.throws(() => E01.validateFilter({ split: 'foo' }), /Estratégia/);
  assert.throws(() => E01.validateFilter({ ageBucket: 'x' }), /idade/);
  assert.throws(() => E01.getMixById(-999), /não encontrado/);
});
