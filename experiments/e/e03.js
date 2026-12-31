(function (root) {
  'use strict';

  const PRESETS = {
    undamped: {
      id: 'undamped',
      label: 'Sem amortecimento (ζ = 0)',
      m: 1000,
      k: 16000,
      zeta: 0,
      u0: 0.1,
      v0: 0,
      duration: 8,
      dt: 0.005,
    },
    building: {
      id: 'building',
      label: 'Edifício típico (ζ = 0,05)',
      m: 1000,
      k: 16000,
      zeta: 0.05,
      u0: 0.1,
      v0: 0,
      duration: 8,
      dt: 0.005,
    },
    underdamped_strong: {
      id: 'underdamped_strong',
      label: 'Subamortecido forte (ζ = 0,25)',
      m: 1000,
      k: 16000,
      zeta: 0.25,
      u0: 0.1,
      v0: 0,
      duration: 8,
      dt: 0.005,
    },
    critical: {
      id: 'critical',
      label: 'Crítico (ζ = 1,00)',
      m: 1000,
      k: 16000,
      zeta: 1.0,
      u0: 0.1,
      v0: 0,
      duration: 8,
      dt: 0.005,
    },
    overdamped: {
      id: 'overdamped',
      label: 'Superamortecido (ζ = 1,60)',
      m: 1000,
      k: 16000,
      zeta: 1.6,
      u0: 0.1,
      v0: 0,
      duration: 8,
      dt: 0.005,
    },
  };

  const REGIME_LABELS = {
    undamped: 'Não amortecido',
    underdamped: 'Subamortecido',
    critical: 'Amortecimento crítico',
    overdamped: 'Superamortecido',
  };

  function validateParams(params) {
    if (!params || typeof params !== 'object') {
      throw new Error('Parâmetros ausentes ou inválidos.');
    }
    const fields = ['m', 'k', 'zeta', 'u0', 'v0', 'duration', 'dt'];
    for (const key of fields) {
      if (typeof params[key] !== 'number' || !Number.isFinite(params[key])) {
        throw new Error(`Parâmetro inválido (${key}): informe um número finito.`);
      }
    }
    const { m, k, zeta, u0, v0, duration, dt } = params;
    if (m <= 0) {
      throw new Error('A massa m deve ser estritamente positiva.');
    }
    if (k <= 0) {
      throw new Error('A rigidez k deve ser estritamente positiva.');
    }
    if (zeta < 0) {
      throw new Error('A razão de amortecimento ζ não pode ser negativa.');
    }
    if (duration <= 0) {
      throw new Error('A duração da simulação deve ser estritamente positiva.');
    }
    if (dt <= 0) {
      throw new Error('O passo de tempo dt deve ser estritamente positivo.');
    }
    if (dt > duration) {
      throw new Error('O passo de tempo dt não pode exceder a duração total.');
    }
    const steps = Math.round(duration / dt);
    if (steps > 50000) {
      throw new Error('Número de passos excessivo (máximo 50.000). Aumente dt ou reduza a duração.');
    }
    return { m, k, zeta, u0, v0, duration, dt };
  }

  function classifyRegime(zeta) {
    if (zeta <= 1e-9) return 'undamped';
    if (zeta < 1 - 1e-9) return 'underdamped';
    if (Math.abs(zeta - 1) <= 1e-9) return 'critical';
    return 'overdamped';
  }

  function computeSystemProperties(params) {
    const p = validateParams(params);
    const omegaN = Math.sqrt(p.k / p.m);
    const freqN = omegaN / (2 * Math.PI);
    const periodN = (2 * Math.PI) / omegaN;
    const cCritical = 2 * Math.sqrt(p.k * p.m);
    const c = p.zeta * cCritical;
    const regime = classifyRegime(p.zeta);
    const regimeLabel = REGIME_LABELS[regime];

    let omegaD = null;
    let periodD = null;
    let logDecrement = null;
    if (regime === 'undamped') {
      omegaD = omegaN;
      periodD = periodN;
      logDecrement = 0;
    } else if (regime === 'underdamped') {
      omegaD = omegaN * Math.sqrt(1 - p.zeta * p.zeta);
      periodD = (2 * Math.PI) / omegaD;
      logDecrement = (2 * Math.PI * p.zeta) / Math.sqrt(1 - p.zeta * p.zeta);
    }

    const initialEnergy = 0.5 * p.m * p.v0 * p.v0 + 0.5 * p.k * p.u0 * p.u0;

    return {
      ...p,
      omegaN,
      freqN,
      periodN,
      cCritical,
      c,
      regime,
      regimeLabel,
      omegaD,
      periodD,
      logDecrement,
      initialEnergy,
    };
  }

  function evaluateAnalytical(params, t) {
    if (typeof t !== 'number' || !Number.isFinite(t) || t < 0) {
      throw new Error('O instante t deve ser um número finito maior ou igual a zero.');
    }
    const props = computeSystemProperties(params);
    const { m, k, zeta, u0, v0, omegaN, omegaD, c, regime, initialEnergy } = props;

    let u;
    let v;
    let envelope = null;

    if (regime === 'undamped') {
      const cosT = Math.cos(omegaN * t);
      const sinT = Math.sin(omegaN * t);
      u = u0 * cosT + (v0 / omegaN) * sinT;
      v = -u0 * omegaN * sinT + v0 * cosT;
      envelope = Math.hypot(u0, v0 / omegaN);
    } else if (regime === 'underdamped') {
      const sigma = zeta * omegaN;
      const A = u0;
      const B = (v0 + sigma * u0) / omegaD;
      const decay = Math.exp(-sigma * t);
      const cosT = Math.cos(omegaD * t);
      const sinT = Math.sin(omegaD * t);
      u = decay * (A * cosT + B * sinT);
      v = decay * (v0 * cosT - (sigma * B + omegaD * A) * sinT);
      envelope = Math.hypot(A, B) * decay;
    } else if (regime === 'critical') {
      const A = u0;
      const B = v0 + omegaN * u0;
      const decay = Math.exp(-omegaN * t);
      u = (A + B * t) * decay;
      v = (v0 - omegaN * B * t) * decay;
      envelope = null;
    } else {
      const beta = omegaN * Math.sqrt(zeta * zeta - 1);
      const r1 = -zeta * omegaN + beta;
      const r2 = -zeta * omegaN - beta;
      const c1 = (v0 - r2 * u0) / (2 * beta);
      const c2 = (r1 * u0 - v0) / (2 * beta);
      const e1 = Math.exp(r1 * t);
      const e2 = Math.exp(r2 * t);
      u = c1 * e1 + c2 * e2;
      v = c1 * r1 * e1 + c2 * r2 * e2;
      envelope = null;
    }

    const a = -(c * v + k * u) / m;
    const ek = 0.5 * m * v * v;
    const ep = 0.5 * k * u * u;
    const eMec = ek + ep;
    const eDiss = regime === 'undamped' ? 0 : Math.max(0, initialEnergy - eMec);

    return { t, u, v, a, ek, ep, eMec, eDiss, envelope };
  }

  function simulateFreeResponse(params) {
    const props = computeSystemProperties(params);
    const { m, k, c, u0, v0, duration, dt, initialEnergy } = props;
    const steps = Math.max(1, Math.round(duration / dt));
    const h = duration / steps;

    const targetSamples = 360;
    const stride = Math.max(1, Math.floor(steps / targetSamples));

    const deriv = (u, v) => {
      const du = v;
      const dv = -(c * v + k * u) / m;
      const dE = c * v * v;
      return [du, dv, dE];
    };

    let u = u0;
    let v = v0;
    let eDissNum = 0;

    let maxDispError = 0;
    let maxVelError = 0;
    let maxEnergyDrift = 0;
    let timeTo5PctEnergy = initialEnergy > 0 && 0.05 * initialEnergy >= initialEnergy ? 0 : null;
    let peakDisp = Math.abs(u0);

    const samples = [];

    for (let i = 0; i <= steps; i++) {
      const t = i * h;
      const exact = evaluateAnalytical(props, t);
      const ekNum = 0.5 * m * v * v;
      const epNum = 0.5 * k * u * u;
      const eMecNum = ekNum + epNum;

      const dispErr = Math.abs(u - exact.u);
      const velErr = Math.abs(v - exact.v);
      const drift = Math.abs(eMecNum + eDissNum - initialEnergy);

      if (dispErr > maxDispError) maxDispError = dispErr;
      if (velErr > maxVelError) maxVelError = velErr;
      if (drift > maxEnergyDrift) maxEnergyDrift = drift;
      if (Math.abs(exact.u) > peakDisp) peakDisp = Math.abs(exact.u);
      if (timeTo5PctEnergy === null && initialEnergy > 0 && exact.eMec <= 0.05 * initialEnergy) {
        timeTo5PctEnergy = t;
      }

      if (i % stride === 0 || i === steps) {
        samples.push({
          t,
          u: exact.u,
          v: exact.v,
          a: exact.a,
          ek: exact.ek,
          ep: exact.ep,
          eMec: exact.eMec,
          eDiss: exact.eDiss,
          envelope: exact.envelope,
          uNum: u,
          vNum: v,
          eDissNum,
          eTotNum: eMecNum + eDissNum,
        });
      }

      if (i < steps) {
        const [du1, dv1, de1] = deriv(u, v);
        const [du2, dv2, de2] = deriv(u + 0.5 * h * du1, v + 0.5 * h * dv1);
        const [du3, dv3, de3] = deriv(u + 0.5 * h * du2, v + 0.5 * h * dv2);
        const [du4, dv4, de4] = deriv(u + h * du3, v + h * dv3);

        u += (h / 6) * (du1 + 2 * du2 + 2 * du3 + du4);
        v += (h / 6) * (dv1 + 2 * dv2 + 2 * dv3 + dv4);
        eDissNum += (h / 6) * (de1 + 2 * de2 + 2 * de3 + de4);
      }
    }

    const relEnergyDrift = initialEnergy > 0 ? maxEnergyDrift / initialEnergy : 0;

    return {
      props,
      steps,
      h,
      maxDispError,
      maxVelError,
      maxEnergyDrift,
      relEnergyDrift,
      timeTo5PctEnergy,
      peakDisp,
      samples,
    };
  }

  function compareRegimes(baseParams) {
    const p = validateParams(baseParams);
    const zetas = [0, 0.05, 0.25, 1.0, 1.6];
    return zetas.map((zeta) => {
      const sim = simulateFreeResponse({ ...p, zeta });
      return {
        zeta,
        regime: sim.props.regime,
        regimeLabel: sim.props.regimeLabel,
        c: sim.props.c,
        periodD: sim.props.periodD,
        logDecrement: sim.props.logDecrement,
        timeTo5PctEnergy: sim.timeTo5PctEnergy,
        maxDispError: sim.maxDispError,
        relEnergyDrift: sim.relEnergyDrift,
      };
    });
  }

  const api = {
    PRESETS,
    REGIME_LABELS,
    validateParams,
    classifyRegime,
    computeSystemProperties,
    evaluateAnalytical,
    simulateFreeResponse,
    compareRegimes,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.E03 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
