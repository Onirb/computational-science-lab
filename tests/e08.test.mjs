import { test } from 'node:test';
import assert from 'node:assert/strict';
import E08 from '../experiments/e/e08.js';

test('E08 · conservação exata de massa (100 u) em todos os 5 cenários e em massa arbitrária', () => {
  for (const preset of Object.values(E08.PRESETS)) {
    const res = E08.computeWasteFlow(preset);
    assert.ok(res.massError < 1e-12, `erro de massa em ${preset.id}: ${res.massError}`);
    assert.ok(Math.abs(res.stageTotals.segregated + res.stageTotals.mixed - preset.totalMass) < 1e-12);
  }
  const scaled = E08.computeWasteFlow({
    ...E08.PRESETS.obra_nova,
    totalMass: 250,
    classA: 170,
    classB: 55,
    classC: 17.5,
    classD: 7.5,
  });
  assert.ok(scaled.massError < 1e-12);
});

test('E08 · circularidade cresce monotonicamente com a taxa de segregação na fonte', () => {
  const sweep = E08.sweepSegregation(E08.PRESETS.obra_nova, 20);
  assert.equal(sweep.length, 21);
  for (let i = 1; i < sweep.length; i++) {
    assert.ok(
      sweep[i].circularRate >= sweep[i - 1].circularRate - 1e-12,
      `não monotônico em idx=${i}: ${sweep[i - 1].circularRate} -> ${sweep[i].circularRate}`
    );
  }
  assert.ok(sweep[20].circularRate > sweep[0].circularRate);
});

test('E08 · aumento da perda na triagem eleva rejeito e reduz reciclagem', () => {
  const low = E08.computeWasteFlow({ ...E08.PRESETS.obra_nova, triageLoss: 0.05 });
  const high = E08.computeWasteFlow({ ...E08.PRESETS.obra_nova, triageLoss: 0.35 });
  assert.ok(high.sinks.rejeitoTriagem > low.sinks.rejeitoTriagem);
  assert.ok(high.sinks.reciclagem < low.sinks.reciclagem);
});

test('E08 · contaminação cruzada maior reduz recuperação da Classe A e amplia aterro', () => {
  const clean = E08.computeWasteFlow({ ...E08.PRESETS.sem_triagem, contaminationFactor: 0.1 });
  const dirty = E08.computeWasteFlow({ ...E08.PRESETS.sem_triagem, contaminationFactor: 0.9 });
  assert.ok(dirty.contaminatedClassAMass > clean.contaminatedClassAMass);
  assert.ok(dirty.sinks.aterroControlado > clean.sinks.aterroControlado);
  assert.ok(dirty.sinks.reciclagem < clean.sinks.reciclagem);
});

test('E08 · segregação 100% ou vazamento 0% zera o descarte irregular', () => {
  const fullSeg = E08.computeWasteFlow({ ...E08.PRESETS.obra_nova, segregationRate: 1 });
  assert.equal(fullSeg.sinks.descarteIrregular, 0);
  const noLeak = E08.computeWasteFlow({ ...E08.PRESETS.sem_triagem, informalLeakage: 0 });
  assert.equal(noLeak.sinks.descarteIrregular, 0);
});

test('E08 · entradas inválidas lançam erros explícitos', () => {
  assert.throws(
    () => E08.validateParams({ ...E08.PRESETS.obra_nova, classA: 50 }),
    /soma das classes/
  );
  assert.throws(
    () => E08.validateParams({ ...E08.PRESETS.obra_nova, segregationRate: 1.5 }),
    /segregationRate/
  );
  assert.throws(
    () => E08.validateParams({ ...E08.PRESETS.obra_nova, totalMass: 0 }),
    /massa total/
  );
  assert.throws(
    () => E08.validateParams({ ...E08.PRESETS.obra_nova, triageLoss: NaN }),
    /finito/
  );
});
