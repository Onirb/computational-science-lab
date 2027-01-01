import { test } from 'node:test';
import assert from 'node:assert/strict';
import E07 from '../experiments/e/e07.js';

test('E07 · linha de base CPM resulta em 15 semanas e BAC = 800', () => {
  const base = E07.scheduleTasks(E07.DEFAULT_TASKS);
  assert.equal(base.totalDuration, 15);
  assert.equal(base.totalCost, 800);
});

test('E07 · atraso puro preserva integralmente a soma de custos (800 = 800)', () => {
  const res = E07.simulateScheduleScenario(E07.PRESETS.pure_delay);
  assert.equal(res.actualDuration, 18);
  assert.equal(res.extraWeeks, 3);
  assert.equal(res.overheadCost, 0);
  assert.ok(Math.abs(res.totalAC - 800) < 1e-9);
});

test('E07 · custo indireto e queda de produtividade elevam custo final de forma determinística', () => {
  const ov = E07.simulateScheduleScenario(E07.PRESETS.delay_overhead);
  assert.equal(ov.overheadCost, 45); // 3 sem * 15k
  assert.ok(Math.abs(ov.totalAC - 845) < 1e-9);

  const pr = E07.simulateScheduleScenario(E07.PRESETS.productivity_drop);
  assert.ok(pr.totalDirectActual > 800);
  assert.ok(pr.overheadCost > 0);
  assert.ok(Math.abs(pr.totalAC - (pr.totalDirectActual + pr.overheadCost)) < 1e-9);
});

test('E07 · viés terminal do SPI clássico é exposto pelo Earned Schedule em AT = 18', () => {
  const res = E07.simulateScheduleScenario(E07.PRESETS.terminal_spi);
  assert.equal(res.metrics.spi, 1);
  assert.ok(Math.abs(res.metrics.es - 15) < 0.06);
  assert.ok(Math.abs(res.metrics.svTime - -3) < 0.06);
  assert.ok(Math.abs(res.metrics.spiTime - 15 / 18) < 0.01);
});

test('E07 · folga da etapa paralela T4 absorve atraso de 1 sem. e propaga apenas acima dela', () => {
  const d1 = E07.simulateScheduleScenario({ delayedTaskId: 'T4', shiftWeeks: 1, statusWeek: 10 });
  assert.equal(d1.actualDuration, 15);
  const d2 = E07.simulateScheduleScenario({ delayedTaskId: 'T4', shiftWeeks: 2, statusWeek: 10 });
  assert.equal(d2.actualDuration, 16);
});

test('E07 · entradas inválidas e ciclos lançam erros explícitos', () => {
  assert.throws(
    () =>
      E07.scheduleTasks([
        { id: 'A', duration: 2, cost: 10, preds: ['B'] },
        { id: 'B', duration: 2, cost: 10, preds: ['A'] },
      ]),
    /Ciclo/
  );
  assert.throws(
    () => E07.scheduleTasks([{ id: 'A', duration: 2, cost: 10, preds: ['Z'] }]),
    /inexistente/
  );
  assert.throws(() => E07.simulateScheduleScenario({ productivityFactor: 0 }), /produtividade/);
  assert.throws(() => E07.simulateScheduleScenario({ shiftWeeks: -1 }), /atraso/);
});
