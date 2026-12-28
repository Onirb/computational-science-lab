(function (root) {
  'use strict';


  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeGaussianRng(seed) {
    const u = mulberry32(seed);
    let spare = null;
    return function () {
      if (spare !== null) {
        const val = spare;
        spare = null;
        return val;
      }
      let u1 = 0;
      let u2 = 0;
      while (u1 <= 1e-12) u1 = u();
      u2 = u();
      const mag = Math.sqrt(-2 * Math.log(u1));
      spare = mag * Math.sin(2 * Math.PI * u2);
      return mag * Math.cos(2 * Math.PI * u2);
    };
  }

  function lineProfile(nu, v0, g) {
    const width = g === undefined ? 1 : Number(g);
    if (!Number.isFinite(width) || width <= 0) {
      throw new Error('Largura g da linha deve ser finita e estritamente positiva.');
    }
    const norm = Math.sqrt(Math.LN2 / Math.PI) / width;
    const d = nu - v0;
    return 1 - norm * Math.exp((-Math.LN2 * d * d) / (width * width));
  }

  function priorDensity(v0, vMin, vMax, priorType) {
    const type = priorType || 'uniform';
    if (!Number.isFinite(vMin) || !Number.isFinite(vMax) || vMax <= vMin) {
      throw new Error('Intervalo [vMin, vMax] inválido para a priori.');
    }
    if (v0 < vMin || v0 > vMax) return 0;
    if (type === 'uniform') {
      return 1 / (vMax - vMin);
    }
    if (type === 'jeffreys') {
      if (vMin <= 0) throw new Error('Priori de Jeffreys requer vMin > 0.');
      return 1 / (v0 * Math.log(vMax / vMin));
    }
    if (type === 'jeffreys_buggy_2022') {
      if (vMin <= 0) throw new Error('Priori de Jeffreys requer vMin > 0.');
      // Precedência histórica defeituosa: (1/v0) * ln(vMax/vMin)
      return (1 / v0) * Math.log(vMax / vMin);
    }
    throw new Error(`Tipo de priori inválido: "${type}".`);
  }

  function generateThreeSeries(options) {
    const opts = options || {};
    const scenario = opts.scenario || 'stationary';
    const sigma = opts.sigma !== undefined ? Number(opts.sigma) : 0.05;
    const g = opts.g !== undefined ? Number(opts.g) : 1.0;
    const seed = opts.seed !== undefined ? opts.seed : 2022;
    if (!Number.isFinite(sigma) || sigma <= 0) {
      throw new Error('Incerteza σ deve ser finita e estritamente positiva.');
    }
    if (!Number.isFinite(g) || g <= 0) {
      throw new Error('Largura g deve ser finita e estritamente positiva.');
    }

    const centers = scenario === 'moving' ? [100.6, 96.4, 103.4] : [100.0, 100.0, 100.0];
    const nPts = 101;
    const vMin = 80;
    const vMax = 120;
    const dv = (vMax - vMin) / (nPts - 1);

    const series = centers.map((v0True, sIdx) => {
      const gauss = makeGaussianRng(seed + sIdx * 997);
      const nu = [];
      const flux = [];
      for (let i = 0; i < nPts; i++) {
        const f = vMin + i * dv;
        nu.push(f);
        flux.push(lineProfile(f, v0True, g) + sigma * gauss());
      }
      return {
        id: `D${sIdx + 1}`,
        label: `Série ${sIdx + 1}`,
        trueV0: v0True,
        nu,
        flux,
      };
    });

    return { scenario, sigma, g, vMin, vMax, centers, series };
  }

  function validateSeriesList(seriesList) {
    if (!Array.isArray(seriesList) || seriesList.length === 0) {
      throw new Error('Informe ao menos uma série espectral.');
    }
    for (const s of seriesList) {
      if (!s || !Array.isArray(s.nu) || !Array.isArray(s.flux) || s.nu.length === 0 || s.nu.length !== s.flux.length) {
        throw new Error('Série espectral malformada ou vazia.');
      }
    }
  }

  function logLikelihood(v0, seriesList, opts) {
    validateSeriesList(seriesList);
    const sigma = opts && opts.sigma !== undefined ? Number(opts.sigma) : 0.05;
    const g = opts && opts.g !== undefined ? Number(opts.g) : 1.0;
    if (!Number.isFinite(sigma) || sigma <= 0) {
      throw new Error('Incerteza σ deve ser finita e estritamente positiva.');
    }
    if (!Number.isFinite(g) || g <= 0) {
      throw new Error('Largura g deve ser finita e estritamente positiva.');
    }

    const inv2Sig2 = 1 / (2 * sigma * sigma);
    const logNorm = -0.5 * Math.log(2 * Math.PI * sigma * sigma);
    let total = 0;
    for (const s of seriesList) {
      for (let i = 0; i < s.nu.length; i++) {
        const model = v0 === null ? 1.0 : lineProfile(s.nu[i], v0, g);
        const diff = s.flux[i] - model;
        total += logNorm - diff * diff * inv2Sig2;
      }
    }
    return total;
  }

  function computeHpdFromDensity(grid, density, level) {
    const target = level === undefined ? 0.95 : level;
    const n = grid.length;
    const dx = (grid[n - 1] - grid[0]) / (n - 1);
    const indices = Array.from({ length: n }, (_, i) => i);
    indices.sort((a, b) => density[b] - density[a]);

    let mass = 0;
    let loIdx = n - 1;
    let hiIdx = 0;
    for (let k = 0; k < n; k++) {
      const idx = indices[k];
      mass += density[idx] * dx;
      if (idx < loIdx) loIdx = idx;
      if (idx > hiIdx) hiIdx = idx;
      if (mass >= target) break;
    }
    return [grid[loIdx], grid[hiIdx]];
  }

  function computeGridPosterior(seriesList, options) {
    validateSeriesList(seriesList);
    const opts = options || {};
    const vMin = opts.vMin !== undefined ? Number(opts.vMin) : 80;
    const vMax = opts.vMax !== undefined ? Number(opts.vMax) : 120;
    const nGrid = opts.nGrid !== undefined ? opts.nGrid : 4001;
    const sigma = opts.sigma !== undefined ? Number(opts.sigma) : 0.05;
    const g = opts.g !== undefined ? Number(opts.g) : 1.0;
    const priorType = opts.priorType || 'uniform';

    if (!Number.isInteger(nGrid) || nGrid < 51) {
      throw new Error('nGrid deve ser inteiro >= 51.');
    }
    const dx = (vMax - vMin) / (nGrid - 1);
    const grid = new Array(nGrid);
    const logUnnorm = new Array(nGrid);
    let maxLog = -Infinity;
    let modeIdx = 0;

    for (let i = 0; i < nGrid; i++) {
      const v0 = vMin + i * dx;
      grid[i] = v0;
      const pr = priorDensity(v0, vMin, vMax, priorType);
      const lp = pr > 0 ? logLikelihood(v0, seriesList, { sigma, g }) + Math.log(pr) : -Infinity;
      logUnnorm[i] = lp;
      if (lp > maxLog) {
        maxLog = lp;
        modeIdx = i;
      }
    }

    const unnorm = logUnnorm.map((lp) => Math.exp(lp - maxLog));
    // Integração trapezoidal
    let area = 0;
    const cdf = new Array(nGrid).fill(0);
    for (let i = 1; i < nGrid; i++) {
      area += 0.5 * (unnorm[i - 1] + unnorm[i]) * dx;
      cdf[i] = area;
    }
    const density = unnorm.map((u) => u / area);
    for (let i = 0; i < nGrid; i++) cdf[i] /= area;

    const logZ = maxLog + Math.log(area);
    let mean = 0;
    for (let i = 1; i < nGrid; i++) {
      mean += 0.5 * (grid[i - 1] * density[i - 1] + grid[i] * density[i]) * dx;
    }
    let variance = 0;
    for (let i = 1; i < nGrid; i++) {
      const d0 = grid[i - 1] - mean;
      const d1 = grid[i] - mean;
      variance += 0.5 * (d0 * d0 * density[i - 1] + d1 * d1 * density[i]) * dx;
    }

    function quantile(q) {
      for (let i = 1; i < nGrid; i++) {
        if (cdf[i] >= q) {
          const frac = (q - cdf[i - 1]) / Math.max(1e-15, cdf[i] - cdf[i - 1]);
          return grid[i - 1] + frac * dx;
        }
      }
      return grid[nGrid - 1];
    }

    const hpd95 = computeHpdFromDensity(grid, density, 0.95);
    return {
      grid,
      density,
      cdf,
      logZ,
      mode: grid[modeIdx],
      mean,
      median: quantile(0.5),
      sd: Math.sqrt(Math.max(0, variance)),
      q025: quantile(0.025),
      q975: quantile(0.975),
      hpd95,
      hpdWidth: hpd95[1] - hpd95[0],
    };
  }

  function compareBayesianModels(threeSeries, opts) {
    validateSeriesList(threeSeries);
    const o = opts || {};
    const logZ_M1 = logLikelihood(null, threeSeries, o);
    const p21 = computeGridPosterior(threeSeries, o);
    const logZ_M21 = p21.logZ;

    let logZ_M22 = 0;
    const individual = threeSeries.map((s) => {
      const post = computeGridPosterior([s], o);
      logZ_M22 += post.logZ;
      return post;
    });

    const mMax = Math.max(logZ_M1, logZ_M21, logZ_M22);
    const e1 = Math.exp(logZ_M1 - mMax);
    const e21 = Math.exp(logZ_M21 - mMax);
    const e22 = Math.exp(logZ_M22 - mMax);
    const sum = e1 + e21 + e22;

    return {
      logZ_M1,
      logZ_M21,
      logZ_M22,
      logB_21_vs_1: logZ_M21 - logZ_M1,
      logB_22_vs_21: logZ_M22 - logZ_M21,
      pM1: e1 / sum,
      pM21: e21 / sum,
      pM22: e22 / sum,
      individual,
    };
  }

  function sortedQuantile(sorted, q) {
    const pos = q * (sorted.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (pos - lo) * (sorted[hi] - sorted[lo]);
  }

  function runMetropolisHastings(seriesList, options) {
    validateSeriesList(seriesList);
    const opts = options || {};
    const nSteps = opts.nSteps !== undefined ? opts.nSteps : 5000;
    const burnIn = opts.burnIn !== undefined ? opts.burnIn : 800;
    const startV0 = opts.startV0 !== undefined ? Number(opts.startV0) : 99.2;
    const stepSd = opts.stepSd !== undefined ? Number(opts.stepSd) : 0.12;
    const vMin = opts.vMin !== undefined ? Number(opts.vMin) : 80;
    const vMax = opts.vMax !== undefined ? Number(opts.vMax) : 120;
    const seed = opts.seed !== undefined ? opts.seed : 101;
    const priorType = opts.priorType || 'uniform';
    const sigma = opts.sigma !== undefined ? Number(opts.sigma) : 0.05;
    const g = opts.g !== undefined ? Number(opts.g) : 1.0;
    const buggyInvertedRatio = Boolean(opts.buggyInvertedRatio);

    if (!Number.isInteger(nSteps) || nSteps < 100) {
      throw new Error('nSteps deve ser inteiro >= 100.');
    }
    if (!Number.isInteger(burnIn) || burnIn < 0 || burnIn >= nSteps) {
      throw new Error('burnIn deve ser inteiro em [0, nSteps - 1].');
    }
    if (!Number.isFinite(stepSd) || stepSd <= 0) {
      throw new Error('Passo stepSd do MCMC deve ser finito e positivo.');
    }

    const u = mulberry32(seed);
    const gauss = makeGaussianRng(seed + 4391);
    let curr = Math.max(vMin + 1e-6, Math.min(vMax - 1e-6, startV0));
    const logPost = (v) => {
      const pr = priorDensity(v, vMin, vMax, priorType);
      if (pr <= 0) return -Infinity;
      return logLikelihood(v, seriesList, { sigma, g }) + Math.log(pr);
    };
    let currLP = logPost(curr);
    const samples = new Array(nSteps);
    let accepted = 0;

    for (let i = 0; i < nSteps; i++) {
      const prop = curr + stepSd * gauss();
      if (prop < vMin || prop > vMax) {
        // Rejeição na fronteira preserva balanço detalhado
        samples[i] = curr;
        continue;
      }
      const propLP = logPost(prop);
      const logAlpha = buggyInvertedRatio ? currLP - propLP : propLP - currLP;
      if (logAlpha >= 0 || Math.log(Math.max(1e-15, u())) < logAlpha) {
        curr = prop;
        currLP = propLP;
        accepted++;
      }
      samples[i] = curr;
    }

    const kept = samples.slice(burnIn);
    const sorted = kept.slice().sort((a, b) => a - b);
    const mean = kept.reduce((s, x) => s + x, 0) / kept.length;
    const variance = kept.reduce((s, x) => s + (x - mean) * (x - mean), 0) / Math.max(1, kept.length - 1);

    // HPD 95% empírico via menor janela contendo 95% das amostras ordenadas
    const span = Math.max(1, Math.floor(0.95 * sorted.length));
    let bestWidth = Infinity;
    let bestLo = sorted[0];
    let bestHi = sorted[sorted.length - 1];
    for (let i = 0; i + span < sorted.length; i++) {
      const w = sorted[i + span] - sorted[i];
      if (w < bestWidth) {
        bestWidth = w;
        bestLo = sorted[i];
        bestHi = sorted[i + span];
      }
    }

    return {
      samples,
      kept,
      acceptanceRate: accepted / nSteps,
      mean,
      median: sortedQuantile(sorted, 0.5),
      sd: Math.sqrt(variance),
      q025: sortedQuantile(sorted, 0.025),
      q975: sortedQuantile(sorted, 0.975),
      hpd95: [bestLo, bestHi],
      hpdWidth: bestWidth,
      startV0,
      seed,
    };
  }

  function runMultiChainDiagnostic(seriesList, options) {
    const opts = options || {};
    const seeds = opts.seeds || [101, 202, 303];
    const starts = opts.starts || [98.5, 100.0, 101.5];
    const chains = seeds.map((seed, idx) =>
      runMetropolisHastings(seriesList, Object.assign({}, opts, { seed, startV0: starts[idx] }))
    );

    const m = chains.length;
    const n = chains[0].kept.length;
    const means = chains.map((c) => c.mean);
    const vars = chains.map((c) => c.sd * c.sd);
    const grandMean = means.reduce((s, x) => s + x, 0) / m;
    const W = vars.reduce((s, x) => s + x, 0) / m;
    const B = (n / Math.max(1, m - 1)) * means.reduce((s, x) => s + (x - grandMean) * (x - grandMean), 0);
    const varHat = ((n - 1) / n) * W + (1 / n) * B;
    const rHat = W > 1e-12 ? Math.sqrt(Math.max(1, varHat / W)) : 1;

    return { chains, rHat, grandMean, withinVar: W, betweenVar: B };
  }

  const api = {
    lineProfile,
    priorDensity,
    generateThreeSeries,
    logLikelihood,
    computeGridPosterior,
    compareBayesianModels,
    runMetropolisHastings,
    runMultiChainDiagnostic,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.D07Model = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
