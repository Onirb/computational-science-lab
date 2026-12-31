import { test } from 'node:test';
import assert from 'node:assert/strict';
import E04 from '../experiments/e/e04.js';

const BASE = {
  areaHa: 25,
  rainMm: 60,
  durationMin: 60,
  impervFrac: 0.45,
  cnPerv: 65,
  cnImp: 98,
  lambda: 0.2,
  method: 'separated',
  dtMin: 2,
};

test('E04 · partição SCS-CN fecha balanço hídrico exato IaEff + F + Q = P', () => {
  for (const cn of [50, 65, 80, 98]) {
    for (const P of [5, 25, 60, 120]) {
      for (const lambda of [0.05, 0.2]) {
        const res = E04.scsPartition(P, cn, lambda);
        assert.ok(Math.abs(res.IaEff + res.F + res.Q - P) < 1e-12);
        assert.ok(res.Q >= 0 && res.F >= 0 && res.IaEff >= 0);
      }
    }
  }
});

test('E04 · hidrograma fecha volume escoado com erro relativo < 1e-12', () => {
  const sim = E04.simulateBasin(BASE);
  assert.ok(sim.volumeRelError < 1e-12, `erro relativo de volume: ${sim.volumeRelError}`);
  assert.ok(Math.abs(sim.totalIa + sim.totalF + sim.totalQ - sim.totalP) < 1e-12);
});

test('E04 · impermeabilização crescente eleva Q e Q_p e antecipa t_p', () => {
  const s1 = E04.simulateBasin({ ...BASE, impervFrac: 0.1 });
  const s2 = E04.simulateBasin({ ...BASE, impervFrac: 0.5 });
  const s3 = E04.simulateBasin({ ...BASE, impervFrac: 0.9 });
  assert.ok(s1.totalQ < s2.totalQ && s2.totalQ < s3.totalQ);
  assert.ok(s1.peakFlowM3s < s2.peakFlowM3s && s2.peakFlowM3s < s3.peakFlowM3s);
  assert.ok(s1.timeToPeakMin > s2.timeToPeakMin && s2.timeToPeakMin > s3.timeToPeakMin);
});

test('E04 · áreas separadas (DCIA) produzem escoamento maior que CN composto (Ormsbee et al., 2020)', () => {
  const sep = E04.simulateBasin({ ...BASE, method: 'separated' });
  const comp = E04.simulateBasin({ ...BASE, method: 'composite' });
  assert.ok(sep.totalQ > comp.totalQ, `esperado separado (${sep.totalQ}) > composto (${comp.totalQ})`);
  const cmp = E04.compareScenarios(BASE);
  assert.ok(cmp.compositeBiasPct < 0);
});

test('E04 · razão λ = 0,05 gera escoamento maior que λ = 0,20 em chuva moderada (Hawkins et al., 2002)', () => {
  const p20 = E04.simulateBasin({ ...BASE, rainMm: 25, impervFrac: 0.6, lambda: 0.2 });
  const p05 = E04.simulateBasin({ ...BASE, rainMm: 25, impervFrac: 0.6, lambda: 0.05 });
  assert.ok(p05.totalQ > p20.totalQ);
});

test('E04 · entradas inválidas lançam erros explícitos', () => {
  assert.throws(() => E04.validateParams({ ...BASE, areaHa: 0 }), /área/);
  assert.throws(() => E04.validateParams({ ...BASE, rainMm: -10 }), /precipitação/);
  assert.throws(() => E04.validateParams({ ...BASE, impervFrac: 1.2 }), /impermeável/);
  assert.throws(() => E04.validateParams({ ...BASE, cnPerv: 20 }), /CN permeável/);
  assert.throws(() => E04.validateParams({ ...BASE, lambda: 0.5 }), /abstração/);
  assert.throws(() => E04.validateParams({ ...BASE, method: 'invalido' }), /Método/);
});
