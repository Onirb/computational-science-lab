(function (root) {
  'use strict';

  const DATA =
    typeof module !== 'undefined' && module.exports
      ? require('./e01-data.js')
      : root.E01_DATA;

  const MODEL_COL_OFFSET = {
    mean: 0,
    ols: 1,
    ols_log: 2,
    tree: 3,
    rf: 4,
  };

  const VALID_SPLITS = ['random', 'group'];
  const AGE_FILTERS = {
    all: { id: 'all', label: 'Todas as idades', test: () => true },
    d_1_7: { id: 'd_1_7', label: '≤ 7 dias', test: (age) => age <= 7 },
    d_14_28: { id: 'd_14_28', label: '14–28 dias', test: (age) => age > 7 && age <= 28 },
    d_56_90: { id: 'd_56_90', label: '56–90 dias', test: (age) => age > 28 && age <= 90 },
    d_100p: { id: 'd_100p', label: '≥ 100 dias', test: (age) => age > 90 },
  };
  const STRENGTH_FILTERS = {
    all: { id: 'all', label: 'Todas as faixas', test: () => true },
    low: { id: 'low', label: '< 30 MPa', test: (s) => s < 30 },
    mid: { id: 'mid', label: '30–60 MPa', test: (s) => s >= 30 && s < 60 },
    high: { id: 'high', label: '≥ 60 MPa', test: (s) => s >= 60 },
  };

  function validateFilter(opts = {}) {
    const model = opts.model || 'rf';
    const split = opts.split || 'group';
    const ageBucket = opts.ageBucket || 'all';
    const strengthBucket = opts.strengthBucket || 'all';

    if (!(model in MODEL_COL_OFFSET)) {
      throw new Error(`Modelo inválido: ${model}.`);
    }
    if (!VALID_SPLITS.includes(split)) {
      throw new Error(`Estratégia de divisão inválida: ${split}.`);
    }
    if (!(ageBucket in AGE_FILTERS)) {
      throw new Error(`Faixa de idade inválida: ${ageBucket}.`);
    }
    if (!(strengthBucket in STRENGTH_FILTERS)) {
      throw new Error(`Faixa de resistência inválida: ${strengthBucket}.`);
    }
    return { model, split, ageBucket, strengthBucket };
  }

  function getDatasetSummary() {
    return {
      attribution: DATA.attribution,
      ...DATA.dataset,
    };
  }

  function getModelComparison() {
    const r = DATA.cvResults.random;
    const g = DATA.cvResults.group;

    const rRank = [...DATA.models].sort((a, b) => r[a.id].rmse - r[b.id].rmse).map((m) => m.id);
    const gRank = [...DATA.models].sort((a, b) => g[a.id].rmse - g[b.id].rmse).map((m) => m.id);

    return DATA.models.map((m) => {
      const rm = r[m.id];
      const gm = g[m.id];
      const rmseInflationPct = rm.rmse > 0 ? ((gm.rmse - rm.rmse) / rm.rmse) * 100 : 0;
      const highInflationPct = rm.rmseHigh > 0 ? ((gm.rmseHigh - rm.rmseHigh) / rm.rmseHigh) * 100 : 0;
      return {
        id: m.id,
        label: m.label,
        random: rm,
        group: gm,
        rmseInflationPct,
        highInflationPct,
        rankRandom: rRank.indexOf(m.id) + 1,
        rankGroup: gRank.indexOf(m.id) + 1,
      };
    });
  }

  function filterPredictions(opts = {}) {
    const f = validateFilter(opts);
    const predCol = (f.split === 'random' ? 3 : 8) + MODEL_COL_OFFSET[f.model];
    const ageFn = AGE_FILTERS[f.ageBucket].test;
    const strFn = STRENGTH_FILTERS[f.strengthBucket].test;

    const points = [];
    for (const row of DATA.oofSeed42) {
      const obs = row[0];
      const age = row[1];
      const mixId = row[2];
      const pred = row[predCol];
      if (ageFn(age) && strFn(obs)) {
        points.push({ obs, pred, err: pred - obs, age, mixId });
      }
    }

    const n = points.length;
    if (n === 0) {
      return { filter: f, count: 0, rmse: null, mae: null, r2: null, meanBias: null, points };
    }

    let sumSq = 0;
    let sumAbs = 0;
    let sumErr = 0;
    let sumY = 0;
    for (const p of points) {
      sumSq += p.err * p.err;
      sumAbs += Math.abs(p.err);
      sumErr += p.err;
      sumY += p.obs;
    }
    const meanY = sumY / n;
    let ssTot = 0;
    for (const p of points) {
      const d = p.obs - meanY;
      ssTot += d * d;
    }

    return {
      filter: f,
      count: n,
      rmse: Math.sqrt(sumSq / n),
      mae: sumAbs / n,
      r2: ssTot > 0 ? 1 - sumSq / ssTot : null,
      meanBias: sumErr / n,
      points,
    };
  }

  function getAgeBreakdown(model = 'rf', split = 'group') {
    return ['d_1_7', 'd_14_28', 'd_56_90', 'd_100p'].map((bucketId) => {
      const res = filterPredictions({ model, split, ageBucket: bucketId, strengthBucket: 'all' });
      return {
        id: bucketId,
        label: AGE_FILTERS[bucketId].label,
        count: res.count,
        rmse: res.rmse,
        mae: res.mae,
        meanBias: res.meanBias,
      };
    });
  }

  function getMixTrajectories() {
    return DATA.trajectories;
  }

  function getMixById(mixId) {
    const found = DATA.trajectories.find((t) => t.mixId === Number(mixId));
    if (!found) {
      throw new Error(`Traço não encontrado: ${mixId}.`);
    }
    return found;
  }

  const api = {
    AGE_FILTERS,
    STRENGTH_FILTERS,
    validateFilter,
    getDatasetSummary,
    getModelComparison,
    filterPredictions,
    getAgeBreakdown,
    getMixTrajectories,
    getMixById,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.E01 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
