(function (root) {
  'use strict';

  const SCENARIOS = {
    calibrated: { id: 'calibrated', label: 'Calibrado (T = 1,0)' },
    overconfident: { id: 'overconfident', label: 'Superconfiante (T = 0,45)' },
    underconfident: { id: 'underconfident', label: 'Subconfiante (T = 2,2)' },
    shifted: { id: 'shifted', label: 'Calibrado no treino + shift de domínio' },
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sigmoid(z) {
    if (z >= 0) {
      const ez = Math.exp(-z);
      return 1 / (1 + ez);
    }
    const ez = Math.exp(z);
    return ez / (1 + ez);
  }

  /**
   * Simulates predicted confidence scores and empirical correctness under optional domain shift.
   */
  function simulatePredictions({
    scenario = 'overconfident',
    shift = 0,
    sampleSize = 1000,
    seed = 102,
  } = {}) {
    if (!SCENARIOS[scenario]) {
      throw new RangeError(`Cenário desconhecido: "${scenario}".`);
    }
    if (typeof shift !== 'number' || !Number.isFinite(shift) || shift < 0 || shift > 3) {
      throw new RangeError('O deslocamento (shift) deve estar entre 0 e 3.');
    }
    if (!Number.isInteger(sampleSize) || sampleSize < 50 || sampleSize > 10000) {
      throw new RangeError('O tamanho da amostra deve ser um inteiro entre 50 e 10000.');
    }
    if (!Number.isInteger(seed)) {
      throw new TypeError('A semente deve ser um inteiro.');
    }

    const rand = mulberry32(seed);
    const effectiveShift = shift + (scenario === 'shifted' ? 1.2 : 0);
    const records = new Array(sampleSize);

    for (let i = 0; i < sampleSize; i++) {
      const latentLogit = -3.2 + 6.4 * rand();
      const baseProb = sigmoid(latentLogit);

      let score = baseProb;
      if (scenario === 'overconfident') {
        score = sigmoid(latentLogit / 0.45);
      } else if (scenario === 'underconfident') {
        score = sigmoid(latentLogit / 2.2);
      }

      const trueProb = sigmoid(latentLogit - effectiveShift);
      const correct = rand() < trueProb;
      records[i] = { score, trueProb, correct };
    }

    return { scenario, shift, effectiveShift, sampleSize, seed, records };
  }

  /**
   * Independently bins predictions and computes ECE, MCE, Brier score, and >= 90% slice metrics.
   */
  function computeCalibration(records, { bins = 10 } = {}) {
    if (!Array.isArray(records) || records.length === 0) {
      throw new TypeError('Os registros para calibração devem formar um array não vazio.');
    }
    if (!Number.isInteger(bins) || bins < 2 || bins > 20) {
      throw new RangeError('O número de faixas deve ser um inteiro entre 2 e 20.');
    }

    const buckets = Array.from({ length: bins }, (_, idx) => ({
      index: idx,
      lo: idx / bins,
      hi: (idx + 1) / bins,
      count: 0,
      correctCount: 0,
      sumScore: 0,
    }));

    let brierSum = 0;
    let totalCorrect = 0;
    let totalScore = 0;
    let highCount = 0;
    let highCorrect = 0;
    let highScoreSum = 0;

    for (const r of records) {
      if (typeof r.score !== 'number' || !Number.isFinite(r.score) || r.score < 0 || r.score > 1) {
        throw new RangeError('Cada escore deve ser finito em [0, 1].');
      }
      const y = r.correct ? 1 : 0;
      brierSum += (r.score - y) * (r.score - y);
      totalCorrect += y;
      totalScore += r.score;

      if (r.score >= 0.9) {
        highCount++;
        highCorrect += y;
        highScoreSum += r.score;
      }

      const rawIdx = Math.floor(r.score * bins);
      const binIdx = Math.min(bins - 1, Math.max(0, rawIdx));
      const b = buckets[binIdx];
      b.count++;
      b.correctCount += y;
      b.sumScore += r.score;
    }

    const n = records.length;
    let ece = 0;
    let mce = 0;

    const binResults = buckets.map((b) => {
      if (b.count === 0) {
        return {
          ...b,
          meanConfidence: null,
          empiricalAccuracy: null,
          gap: null,
        };
      }
      const meanConfidence = b.sumScore / b.count;
      const empiricalAccuracy = b.correctCount / b.count;
      const gap = Math.abs(empiricalAccuracy - meanConfidence);
      ece += (b.count / n) * gap;
      mce = Math.max(mce, gap);
      return {
        ...b,
        meanConfidence,
        empiricalAccuracy,
        gap,
      };
    });

    return {
      n,
      bins: binResults,
      ece,
      mce,
      brier: brierSum / n,
      overallAccuracy: totalCorrect / n,
      meanConfidence: totalScore / n,
      totalCorrect,
      highConf: {
        count: highCount,
        correctCount: highCorrect,
        meanConfidence: highCount > 0 ? highScoreSum / highCount : null,
        empiricalAccuracy: highCount > 0 ? highCorrect / highCount : null,
      },
    };
  }

  function analyzeCalibration(params = {}) {
    const sim = simulatePredictions(params);
    const cal = computeCalibration(sim.records, { bins: params.bins ?? 10 });
    return { ...sim, calibration: cal };
  }

  const api = {
    SCENARIOS,
    simulatePredictions,
    computeCalibration,
    analyzeCalibration,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.D02 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
