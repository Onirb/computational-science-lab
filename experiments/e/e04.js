(function (root) {
  'use strict';

  const PRESETS = {
    natural: {
      id: 'natural',
      label: 'Bacia natural (10% imp.)',
      areaHa: 25,
      rainMm: 60,
      durationMin: 60,
      impervFrac: 0.1,
      cnPerv: 65,
      cnImp: 98,
      lambda: 0.2,
      method: 'separated',
      dtMin: 2,
    },
    suburban: {
      id: 'suburban',
      label: 'Suburbana (45% imp.)',
      areaHa: 25,
      rainMm: 60,
      durationMin: 60,
      impervFrac: 0.45,
      cnPerv: 65,
      cnImp: 98,
      lambda: 0.2,
      method: 'separated',
      dtMin: 2,
    },
    dense_urban: {
      id: 'dense_urban',
      label: 'Urbana densa (80% imp.)',
      areaHa: 25,
      rainMm: 60,
      durationMin: 60,
      impervFrac: 0.8,
      cnPerv: 65,
      cnImp: 98,
      lambda: 0.2,
      method: 'separated',
      dtMin: 2,
    },
    frequent_storm: {
      id: 'frequent_storm',
      label: 'Chuva frequente 25 mm (λ=0,05)',
      areaHa: 25,
      rainMm: 25,
      durationMin: 40,
      impervFrac: 0.6,
      cnPerv: 65,
      cnImp: 98,
      lambda: 0.05,
      method: 'separated',
      dtMin: 2,
    },
  };

  function validateParams(params) {
    if (!params || typeof params !== 'object') {
      throw new Error('Parâmetros ausentes ou inválidos.');
    }
    const numFields = ['areaHa', 'rainMm', 'durationMin', 'impervFrac', 'cnPerv', 'cnImp', 'lambda', 'dtMin'];
    for (const key of numFields) {
      if (typeof params[key] !== 'number' || !Number.isFinite(params[key])) {
        throw new Error(`Parâmetro inválido (${key}): informe um número finito.`);
      }
    }
    const { areaHa, rainMm, durationMin, impervFrac, cnPerv, cnImp, lambda, dtMin, method = 'separated' } = params;
    if (areaHa <= 0) throw new Error('A área da bacia deve ser positiva (ha).');
    if (rainMm <= 0) throw new Error('A precipitação total deve ser positiva (mm).');
    if (durationMin <= 0) throw new Error('A duração da chuva deve ser positiva (min).');
    if (impervFrac < 0 || impervFrac > 1) throw new Error('A fração impermeável deve estar entre 0 e 1.');
    if (cnPerv < 30 || cnPerv > 95) throw new Error('CN permeável deve estar entre 30 e 95.');
    if (cnImp < 90 || cnImp > 99.5) throw new Error('CN impermeável deve estar entre 90 e 99,5.');
    if (lambda < 0.01 || lambda > 0.3) throw new Error('A razão de abstração inicial λ deve estar entre 0,01 e 0,30.');
    if (dtMin <= 0 || dtMin > durationMin) throw new Error('O passo dt deve ser positivo e menor ou igual à duração.');
    if (method !== 'separated' && method !== 'composite') {
      throw new Error('Método inválido: use "separated" ou "composite".');
    }
    return { areaHa, rainMm, durationMin, impervFrac, cnPerv, cnImp, lambda, dtMin, method };
  }

  function scsPartition(P, cn, lambda = 0.2) {
    if (!Number.isFinite(P) || P < 0) throw new Error('Precipitação P deve ser finita e não negativa.');
    if (!Number.isFinite(cn) || cn <= 0 || cn > 100) throw new Error('CN deve estar no intervalo (0, 100].');
    if (!Number.isFinite(lambda) || lambda < 0) throw new Error('λ deve ser finito e não negativo.');
    const S = 25400 / cn - 254;
    const Ia = lambda * S;
    if (P <= Ia) {
      return { P, S, Ia, IaEff: P, F: 0, Q: 0 };
    }
    const Q = ((P - Ia) * (P - Ia)) / (P - Ia + S);
    const F = P - Ia - Q;
    return { P, S, Ia, IaEff: Ia, F, Q };
  }

  function buildHyetograph(rainMm, durationMin, dtMin) {
    const nRain = Math.max(1, Math.round(durationMin / dtMin));
    const peakPos = 0.4 * durationMin;
    const weights = [];
    let wSum = 0;
    for (let i = 0; i < nRain; i++) {
      const tMid = (i + 0.5) * dtMin;
      let w;
      if (tMid <= peakPos) {
        w = peakPos > 0 ? tMid / peakPos : 1;
      } else {
        w = durationMin > peakPos ? (durationMin - tMid) / (durationMin - peakPos) : 1;
      }
      const val = Math.max(0.05, w);
      weights.push(val);
      wSum += val;
    }
    let cumP = 0;
    return weights.map((w, i) => {
      const dP = (w / wSum) * rainMm;
      cumP += dP;
      return {
        index: i,
        tStartMin: i * dtMin,
        tEndMin: (i + 1) * dtMin,
        dP,
        intensityMmH: dP / (dtMin / 60),
        cumP,
      };
    });
  }

  function buildUnitHydrograph(tpMin, tbMin, dtMin) {
    const nUH = Math.max(2, Math.ceil(tbMin / dtMin) + 1);
    const raw = [];
    let rawSum = 0;
    for (let k = 0; k < nUH; k++) {
      const tMid = (k + 0.5) * dtMin;
      let val = 0;
      if (tMid <= tpMin) {
        val = tpMin > 0 ? tMid / tpMin : 1;
      } else if (tMid < tbMin) {
        val = (tbMin - tMid) / (tbMin - tpMin);
      }
      val = Math.max(0, val);
      raw.push(val);
      rawSum += val;
    }
    if (rawSum <= 0) return [1];
    return raw.map((v) => v / rawSum);
  }

  function simulateBasin(params) {
    const p = validateParams(params);
    const areaM2 = p.areaHa * 10000;
    const cnComposite = p.impervFrac * p.cnImp + (1 - p.impervFrac) * p.cnPerv;

    const hyetograph = buildHyetograph(p.rainMm, p.durationMin, p.dtMin);
    const incRunoff = [];
    let prevQ = 0;
    let finalIa = 0;
    let finalF = 0;
    let finalQ = 0;

    for (const step of hyetograph) {
      let part;
      if (p.method === 'separated') {
        const pImp = scsPartition(step.cumP, p.cnImp, p.lambda);
        const pPerv = scsPartition(step.cumP, p.cnPerv, p.lambda);
        part = {
          IaEff: p.impervFrac * pImp.IaEff + (1 - p.impervFrac) * pPerv.IaEff,
          F: p.impervFrac * pImp.F + (1 - p.impervFrac) * pPerv.F,
          Q: p.impervFrac * pImp.Q + (1 - p.impervFrac) * pPerv.Q,
        };
      } else {
        part = scsPartition(step.cumP, cnComposite, p.lambda);
      }
      const dQ = Math.max(0, part.Q - prevQ);
      incRunoff.push(dQ);
      step.dQ = dQ;
      prevQ = part.Q;
      finalIa = part.IaEff;
      finalF = part.F;
      finalQ = part.Q;
    }

    const tcMin = 35 * (1 - 0.65 * p.impervFrac);
    const tLagMin = 0.6 * tcMin;
    const tpMin = 0.5 * p.dtMin + tLagMin;
    const tbMin = 2.67 * tpMin;
    const uh = buildUnitHydrograph(tpMin, tbMin, p.dtMin);

    const nOut = hyetograph.length + uh.length - 1;
    const convFactor = (areaM2 * 1e-3) / (60 * p.dtMin);
    const hydrograph = [];
    let peakFlowM3s = 0;
    let timeToPeakMin = 0;
    let hydrographVolumeM3 = 0;

    for (let n = 0; n < nOut; n++) {
      let sum = 0;
      for (let i = 0; i < hyetograph.length; i++) {
        const k = n - i;
        if (k >= 0 && k < uh.length) {
          sum += incRunoff[i] * uh[k];
        }
      }
      const qM3s = convFactor * sum;
      const tMin = (n + 0.5) * p.dtMin;
      hydrograph.push({ tMin, qM3s });
      hydrographVolumeM3 += qM3s * 60 * p.dtMin;
      if (qM3s > peakFlowM3s) {
        peakFlowM3s = qM3s;
        timeToPeakMin = tMin;
      }
    }

    const totalP = p.rainMm;
    const runoffVolumeM3 = finalQ * 1e-3 * areaM2;
    const volumeRelError = runoffVolumeM3 > 0 ? Math.abs(hydrographVolumeM3 - runoffVolumeM3) / runoffVolumeM3 : 0;

    return {
      params: p,
      cnComposite,
      tcMin,
      tpMin,
      tbMin,
      totalP,
      totalIa: finalIa,
      totalF: finalF,
      totalQ: finalQ,
      runoffCoeff: totalP > 0 ? finalQ / totalP : 0,
      peakFlowM3s,
      timeToPeakMin,
      runoffVolumeM3,
      hydrographVolumeM3,
      volumeRelError,
      hyetograph,
      hydrograph,
    };
  }

  function compareScenarios(baseParams) {
    const p = validateParams(baseParams);
    const natural = simulateBasin({ ...p, impervFrac: 0.1, lambda: 0.2, method: 'separated' });
    const urbanSeparated = simulateBasin({ ...p, method: 'separated' });
    const urbanComposite = simulateBasin({ ...p, method: 'composite' });
    const urbanLowLambda = simulateBasin({ ...p, lambda: 0.05, method: 'separated' });

    const compositeBiasPct = urbanSeparated.totalQ > 0
      ? ((urbanComposite.totalQ - urbanSeparated.totalQ) / urbanSeparated.totalQ) * 100
      : 0;
    const peakRatioVsNatural = natural.peakFlowM3s > 0
      ? urbanSeparated.peakFlowM3s / natural.peakFlowM3s
      : 0;

    return {
      natural,
      urbanSeparated,
      urbanComposite,
      urbanLowLambda,
      compositeBiasPct,
      peakRatioVsNatural,
    };
  }

  const api = {
    PRESETS,
    validateParams,
    scsPartition,
    buildHyetograph,
    simulateBasin,
    compareScenarios,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.E04 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
