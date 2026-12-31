import { test } from 'node:test';
import assert from 'node:assert/strict';
import E03 from '../experiments/e/e03.js';

const BASE = { m: 1000, k: 16000, u0: 0.1, v0: 0, duration: 8, dt: 0.005 };

test('E03 · sistema não amortecido (ζ = 0) conserva energia e coincide com a solução analítica', () => {
  const sim = E03.simulateFreeResponse({ ...BASE, zeta: 0 });
  assert.equal(sim.props.regime, 'undamped');
  assert.ok(Math.abs(sim.props.omegaN - 4) < 1e-12);
  assert.ok(Math.abs(sim.props.periodN - Math.PI / 2) < 1e-12);
  assert.equal(sim.props.c, 0);
  assert.ok(sim.maxDispError < 1e-6);
  assert.ok(sim.maxVelError < 1e-5);
  assert.ok(sim.relEnergyDrift < 1e-6);
  assert.equal(sim.timeTo5PctEnergy, null);
  for (const pt of sim.samples) {
    assert.equal(pt.eDiss, 0);
  }
});

test('E03 · sistema subamortecido (ζ = 0,05) confere ω_d, decremento logarítmico e dissipação', () => {
  const zeta = 0.05;
  const params = { ...BASE, zeta };
  const sim = E03.simulateFreeResponse(params);
  assert.equal(sim.props.regime, 'underdamped');
  const expectedOmegaD = 4 * Math.sqrt(1 - zeta * zeta);
  const expectedDelta = (2 * Math.PI * zeta) / Math.sqrt(1 - zeta * zeta);
  assert.ok(Math.abs(sim.props.omegaD - expectedOmegaD) < 1e-12);
  assert.ok(Math.abs(sim.props.logDecrement - expectedDelta) < 1e-12);

  const uStart = E03.evaluateAnalytical(params, 0).u;
  const uOnePeriod = E03.evaluateAnalytical(params, sim.props.periodD).u;
  assert.ok(Math.abs(uOnePeriod / uStart - Math.exp(-expectedDelta)) < 1e-12);

  assert.ok(sim.maxDispError < 1e-6);
  assert.ok(sim.relEnergyDrift < 1e-6);
});

test('E03 · amortecimento crítico (ζ = 1) e superamortecido (ζ = 1,6) não oscilam e crítico assenta mais rápido', () => {
  const crit = E03.simulateFreeResponse({ ...BASE, zeta: 1.0 });
  const over = E03.simulateFreeResponse({ ...BASE, zeta: 1.6 });
  assert.equal(crit.props.regime, 'critical');
  assert.equal(over.props.regime, 'overdamped');
  assert.equal(crit.props.periodD, null);
  assert.equal(over.props.periodD, null);
  assert.ok(crit.maxDispError < 1e-6);
  assert.ok(over.maxDispError < 1e-6);
  assert.ok(crit.relEnergyDrift < 1e-6);
  assert.ok(over.relEnergyDrift < 1e-6);

  for (const pt of crit.samples) {
    assert.ok(pt.u >= -1e-12, `crítico não deve inverter sinal: u=${pt.u}`);
  }
  for (const pt of over.samples) {
    assert.ok(pt.u >= -1e-12, `superamortecido não deve inverter sinal: u=${pt.u}`);
  }

  const uCrit = E03.evaluateAnalytical({ ...BASE, zeta: 1.0 }, 1.0).u;
  const uOver = E03.evaluateAnalytical({ ...BASE, zeta: 1.6 }, 1.0).u;
  assert.ok(uCrit < uOver, `esperado u_crit(${uCrit}) < u_over(${uOver}) em t = 1,0 s`);
});

test('E03 · velocidade inicial não nula (u₀ = 0, v₀ = 0,5) confere em todos os 4 regimes', () => {
  const paramsBase = { ...BASE, u0: 0, v0: 0.5 };
  for (const zeta of [0, 0.15, 1.0, 1.5]) {
    const sim = E03.simulateFreeResponse({ ...paramsBase, zeta });
    assert.ok(Math.abs(sim.props.initialEnergy - 0.5 * 1000 * 0.25) < 1e-12);
    assert.ok(Math.abs(sim.samples[0].u) < 1e-12);
    assert.ok(Math.abs(sim.samples[0].v - 0.5) < 1e-12);
    assert.ok(sim.maxDispError < 1e-6, `falha RK4 para ζ=${zeta}: ${sim.maxDispError}`);
    assert.ok(sim.relEnergyDrift < 1e-6, `deriva de energia para ζ=${zeta}: ${sim.relEnergyDrift}`);
  }
});

test('E03 · compareRegimes retorna 5 regimes com c monotônico e tempo até 5% coerente', () => {
  const rows = E03.compareRegimes({ ...BASE, zeta: 0.05 });
  assert.equal(rows.length, 5);
  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i].c > rows[i - 1].c);
  }
  assert.equal(rows[0].timeTo5PctEnergy, null);
  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i].timeTo5PctEnergy !== null && Number.isFinite(rows[i].timeTo5PctEnergy));
  }
});

test('E03 · entradas inválidas lançam erros explícitos', () => {
  assert.throws(() => E03.validateParams({ ...BASE, zeta: 0, m: 0 }), /massa/);
  assert.throws(() => E03.validateParams({ ...BASE, zeta: 0, k: -10 }), /rigidez/);
  assert.throws(() => E03.validateParams({ ...BASE, zeta: -0.1 }), /amortecimento/);
  assert.throws(() => E03.validateParams({ ...BASE, zeta: 0, duration: 0 }), /duração/);
  assert.throws(() => E03.validateParams({ ...BASE, zeta: 0, dt: 0 }), /passo/);
  assert.throws(() => E03.validateParams({ ...BASE, zeta: 0, dt: 10 }), /duração/);
  assert.throws(() => E03.validateParams({ ...BASE, zeta: NaN }), /finito/);
  assert.throws(() => E03.evaluateAnalytical({ ...BASE, zeta: 0 }, -0.5), /instante/);
});
