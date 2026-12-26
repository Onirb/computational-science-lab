(function (root) {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  const DOC_TEMPLATES = [
    { docType: 'Recibo fictício', field: 'valor_total', expected: 'R$ 450,00', wrong: 'R$ 420,00' },
    { docType: 'Recibo fictício', field: 'data_pagamento', expected: '2026-03-14', wrong: '2026-03-28' },
    { docType: 'Exercício de Física', field: 'energia_cinetica', expected: '50,0 J', wrong: '100,0 J' },
    { docType: 'Exercício de Matemática', field: 'raiz_positiva', expected: 'x = 3,0', wrong: 'x = −3,0' },
  ];

  function buildSplit(rand, count, prefix) {
    const records = new Array(count);
    for (let i = 0; i < count; i++) {
      // Score spans [0.05, 0.99] with emphasis on moderate-to-high confidence
      const u = rand();
      const score = Number(clamp(0.05 + 0.94 * Math.pow(u, 0.72), 0.05, 0.99).toFixed(4));
      const trueProb = clamp(0.08 + 0.88 * Math.pow(score, 1.3), 0.02, 0.98);
      const isCorrect = rand() < trueProb;
      const tpl = DOC_TEMPLATES[(i + Math.floor(rand() * 4)) % DOC_TEMPLATES.length];
      records[i] = {
        id: `${prefix}-${String(i + 1).padStart(3, '0')}`,
        docType: tpl.docType,
        field: tpl.field,
        expected: tpl.expected,
        extracted: isCorrect ? tpl.expected : tpl.wrong,
        score,
        trueProb,
        isCorrect,
      };
    }
    return records;
  }

  /**
   * Generates deterministic synthetic validation and reserved test sets.
   */
  function generateDataset({ seed = 42, nVal = 200, nTest = 200 } = {}) {
    if (!Number.isInteger(seed) || !Number.isInteger(nVal) || nVal < 10 || !Number.isInteger(nTest) || nTest < 10) {
      throw new RangeError('seed, nVal (>= 10) e nTest (>= 10) devem ser inteiros válidos.');
    }
    const rand = mulberry32(seed);
    const validation = buildSplit(rand, nVal, 'VAL');
    const test = buildSplit(rand, nTest, 'TST');
    return {
      seed,
      validation,
      test,
      sample10: test.slice(0, 10),
    };
  }

  function validatePolicyParams(records, { threshold, errorCost, reviewCost, reviewAccuracy }) {
    if (!Array.isArray(records) || records.length === 0) {
      throw new TypeError('O conjunto de registros deve ser um array não vazio.');
    }
    if (typeof threshold !== 'number' || !Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
      throw new RangeError('O limiar τ deve estar entre 0 e 1.');
    }
    if (typeof errorCost !== 'number' || !Number.isFinite(errorCost) || errorCost < 0) {
      throw new RangeError('O custo do erro deve ser um número finito ≥ 0.');
    }
    if (typeof reviewCost !== 'number' || !Number.isFinite(reviewCost) || reviewCost < 0) {
      throw new RangeError('O custo da revisão deve ser um número finito ≥ 0.');
    }
    if (typeof reviewAccuracy !== 'number' || !Number.isFinite(reviewAccuracy) || reviewAccuracy < 0 || reviewAccuracy > 1) {
      throw new RangeError('A precisão da revisão humana deve estar entre 0 e 1.');
    }
  }

  /**
   * Evaluates expected cost and operational metrics for a given acceptance threshold.
   */
  function evaluateThreshold(records, { threshold = 0.75, errorCost = 20, reviewCost = 3, reviewAccuracy = 1.0 } = {}) {
    validatePolicyParams(records, { threshold, errorCost, reviewCost, reviewAccuracy });

    let autoCount = 0;
    let autoErrors = 0;
    let autoCorrect = 0;
    let reviewCount = 0;
    let reviewInitiallyWrong = 0;

    for (const r of records) {
      if (r.score >= threshold) {
        autoCount++;
        if (r.isCorrect) autoCorrect++;
        else autoErrors++;
      } else {
        reviewCount++;
        if (!r.isCorrect) reviewInitiallyWrong++;
      }
    }

    const n = records.length;
    const escapedFromReview = reviewInitiallyWrong * (1 - reviewAccuracy);
    const escapedErrors = autoErrors + escapedFromReview;
    const totalCost = autoErrors * errorCost + reviewCount * reviewCost + escapedFromReview * errorCost;

    return {
      n,
      threshold,
      autoCount,
      autoCorrect,
      autoErrors,
      reviewCount,
      reviewInitiallyWrong,
      escapedErrors,
      totalCost,
      costPerDoc: totalCost / n,
      autoRate: autoCount / n,
      reviewRate: reviewCount / n,
      autoErrorRate: autoCount > 0 ? autoErrors / autoCount : 0,
    };
  }

  /**
   * Scans candidate thresholds to find the minimum expected cost policy.
   */
  function findOptimalThreshold(records, { errorCost = 20, reviewCost = 3, reviewAccuracy = 1.0, steps = 100 } = {}) {
    if (!Number.isInteger(steps) || steps < 2 || steps > 1000) {
      throw new RangeError('steps deve ser um inteiro entre 2 e 1000.');
    }
    let bestThreshold = 0;
    let bestMetrics = null;
    const curve = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const m = evaluateThreshold(records, { threshold: t, errorCost, reviewCost, reviewAccuracy });
      curve.push(m);
      if (!bestMetrics || m.totalCost < bestMetrics.totalCost - 1e-12) {
        bestThreshold = t;
        bestMetrics = m;
      }
    }
    return { bestThreshold, bestMetrics, curve };
  }

  /**
   * Full validation + reserved test evaluation with 10 manual audit rows.
   */
  function analyzePolicy({
    seed = 42,
    threshold = 0.75,
    errorCost = 20,
    reviewCost = 3,
    reviewAccuracy = 1.0,
  } = {}) {
    const dataset = generateDataset({ seed });
    const valMetrics = evaluateThreshold(dataset.validation, { threshold, errorCost, reviewCost, reviewAccuracy });
    const testMetrics = evaluateThreshold(dataset.test, { threshold, errorCost, reviewCost, reviewAccuracy });

    const valOptimal = findOptimalThreshold(dataset.validation, { errorCost, reviewCost, reviewAccuracy });
    const testOptimalCurve = findOptimalThreshold(dataset.test, { errorCost, reviewCost, reviewAccuracy }).curve;
    const testAtValOpt = evaluateThreshold(dataset.test, {
      threshold: valOptimal.bestThreshold,
      errorCost,
      reviewCost,
      reviewAccuracy,
    });

    const sampleRows = dataset.sample10.map((r) => {
      const decision = r.score >= threshold ? 'Auto' : 'Revisão';
      const individualCost =
        decision === 'Auto'
          ? r.isCorrect
            ? 0
            : errorCost
          : reviewCost + (r.isCorrect ? 0 : (1 - reviewAccuracy) * errorCost);
      return {
        ...r,
        decision,
        individualCost,
      };
    });

    return {
      dataset,
      valMetrics,
      testMetrics,
      valOptimal,
      testOptimalCurve,
      testAtValOpt,
      sampleRows,
    };
  }

  const api = {
    generateDataset,
    evaluateThreshold,
    findOptimalThreshold,
    analyzePolicy,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.D01 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
