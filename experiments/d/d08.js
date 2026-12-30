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

  function validateGPParams(params) {
    if (!params || typeof params !== 'object') {
      throw new Error('Parâmetros do processo gaussiano ausentes ou inválidos.');
    }
    const eta1 = Number(params.eta1);
    const eta2 = Number(params.eta2);
    const eta3 = Number(params.eta3);
    const eta4 = Number(params.eta4);
    const jitter = Number(params.jitter);
    const kernelType = params.kernelType || 'qp';

    if (!['qp', 'se', 'white'].includes(kernelType)) {
      throw new Error(`Kernel inválido: "${kernelType}". Use "qp", "se" ou "white".`);
    }
    if (!Number.isFinite(eta1) || eta1 < 0) {
      throw new Error('Amplitude η₁ deve ser um número finito não negativo.');
    }
    if (!Number.isFinite(eta2) || eta2 <= 0) {
      throw new Error('Escala de decaimento η₂ deve ser finita e estritamente positiva.');
    }
    if (!Number.isFinite(eta3) || eta3 <= 0) {
      throw new Error('Período de rotação η₃ deve ser finito e estritamente positivo.');
    }
    if (!Number.isFinite(eta4) || eta4 <= 0) {
      throw new Error('Complexidade harmônica η₄ deve ser finita e estritamente positiva.');
    }
    if (!Number.isFinite(jitter) || jitter < 0) {
      throw new Error('Jitter s deve ser um número finito não negativo.');
    }
    return { eta1, eta2, eta3, eta4, jitter, kernelType };
  }

  function choleskyDecompose(A) {
    const n = A.length;
    if (n === 0) throw new Error('Matriz vazia na decomposição de Cholesky.');
    const L = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        let sum = A[i][j];
        for (let k = 0; k < j; k++) {
          sum -= L[i][k] * L[j][k];
        }
        if (i === j) {
          if (!Number.isFinite(sum) || sum <= 1e-12) {
            throw new Error(`Matriz não positiva definida no pivô (${i}, ${i}): ${sum}.`);
          }
          L[i][j] = Math.sqrt(sum);
        } else {
          L[i][j] = sum / L[j][j];
        }
      }
    }
    return L;
  }

  function choleskySolve(L, b) {
    const n = L.length;
    const y = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let sum = b[i];
      for (let k = 0; k < i; k++) sum -= L[i][k] * y[k];
      y[i] = sum / L[i][i];
    }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let sum = y[i];
      for (let k = i + 1; k < n; k++) sum -= L[k][i] * x[k];
      x[i] = sum / L[i][i];
    }
    return x;
  }

  function choleskyLogDet(L) {
    let s = 0;
    for (let i = 0; i < L.length; i++) {
      s += Math.log(L[i][i]);
    }
    return 2 * s;
  }

  function kernelValue(t1, t2, rawParams, opts) {
    const p = validateGPParams(rawParams);
    const includeJitter = !opts || opts.includeJitter !== false;
    const dt = t1 - t2;
    const same = dt === 0;
    let val = 0;
    if (p.kernelType === 'qp') {
      const seTerm = (dt * dt) / (2 * p.eta2 * p.eta2);
      const sTerm = Math.sin((Math.PI * dt) / p.eta3);
      const perTerm = (2 * sTerm * sTerm) / (p.eta4 * p.eta4);
      val = p.eta1 * p.eta1 * Math.exp(-seTerm - perTerm);
    } else if (p.kernelType === 'se') {
      val = p.eta1 * p.eta1 * Math.exp(-(dt * dt) / (2 * p.eta2 * p.eta2));
    } else {
      val = same ? p.eta1 * p.eta1 : 0;
    }
    if (same && includeJitter) {
      val += p.jitter * p.jitter;
    }
    return val;
  }

  function buildTrainCovMatrix(times, sdrvs, p, extraDiagEps) {
    const n = times.length;
    const eps = extraDiagEps || 1e-8;
    const K = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        let v = kernelValue(times[i], times[j], p, { includeJitter: false });
        if (i === j) {
          v += p.jitter * p.jitter + sdrvs[i] * sdrvs[i] + eps;
        }
        K[i][j] = v;
        K[j][i] = v;
      }
    }
    return K;
  }

  function buildCrossCovMatrix(timesA, timesB, p) {
    const nA = timesA.length;
    const nB = timesB.length;
    const K = Array.from({ length: nA }, () => new Array(nB).fill(0));
    for (let i = 0; i < nA; i++) {
      for (let j = 0; j < nB; j++) {
        K[i][j] = kernelValue(timesA[i], timesB[j], p, { includeJitter: false });
      }
    }
    return K;
  }

  function generateSyntheticRVSeries(options) {
    const opts = options || {};
    const n = opts.n !== undefined ? opts.n : 64;
    const seed = opts.seed !== undefined ? opts.seed : 41248;
    const injectedPlanet = opts.injectedPlanet || null;
    if (!Number.isInteger(n) || n < 10) {
      throw new Error('Número de observações n deve ser inteiro >= 10.');
    }

    const u = mulberry32(seed);
    const gauss = makeGaussianRng(seed + 1009);
    const n1 = Math.floor(n / 2);
    const n2 = n - n1;
    const times = [];

    for (let i = 0; i < n1; i++) {
      const base = (i / Math.max(1, n1 - 1)) * 108;
      const jitterT = i === 0 ? 0 : (u() - 0.5) * 1.4;
      times.push(Math.max(0, Math.min(110, base + jitterT)));
    }
    for (let i = 0; i < n2; i++) {
      const base = 212 + (i / Math.max(1, n2 - 1)) * 113;
      const jitterT = (u() - 0.5) * 1.4;
      times.push(Math.max(210, Math.min(325, base + jitterT)));
    }
    times.sort((a, b) => a - b);

    const trueParams = {
      eta1: 3.2,
      eta2: 42.6,
      eta3: 25.0,
      eta4: 0.7,
      jitter: 0.8,
      kernelType: 'qp',
    };

    const sdrvs = times.map(() => 0.9 + u() * 1.1);
    const Ktrue = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        let v = kernelValue(times[i], times[j], trueParams, { includeJitter: false });
        if (i === j) v += 1e-6;
        Ktrue[i][j] = v;
        Ktrue[j][i] = v;
      }
    }
    const Ltrue = choleskyDecompose(Ktrue);
    const z = Array.from({ length: n }, () => gauss());
    const activity = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j <= i; j++) s += Ltrue[i][j] * z[j];
      activity[i] = s;
    }

    const planetActive = injectedPlanet && Number(injectedPlanet.K) > 0 && Number(injectedPlanet.P) > 0;
    const pK = planetActive ? Number(injectedPlanet.K) : 0;
    const pP = planetActive ? Number(injectedPlanet.P) : 14;
    const pPhi = planetActive && Number.isFinite(injectedPlanet.phi) ? Number(injectedPlanet.phi) : 0.4;

    const points = times.map((t, i) => {
      const planet = planetActive ? pK * Math.sin((2 * Math.PI * t) / pP + pPhi) : 0;
      const noise = (sdrvs[i] + trueParams.jitter * 0.4) * gauss();
      const rv = activity[i] + planet + noise;
      return {
        index: i,
        time: t,
        rv,
        sdrv: sdrvs[i],
        activity: activity[i],
        planet,
      };
    });

    return {
      points,
      trueParams,
      injectedPlanet: { K: pK, P: pP, phi: pPhi },
    };
  }

  function computeLmlFromL(L, y) {
    const n = y.length;
    const alpha = choleskySolve(L, y);
    let quad = 0;
    for (let i = 0; i < n; i++) quad += y[i] * alpha[i];
    const logDet = choleskyLogDet(L);
    const dataFit = -0.5 * quad;
    const complexity = -0.5 * logDet;
    const constTerm = -0.5 * n * Math.log(2 * Math.PI);
    return {
      alpha,
      dataFit,
      complexity,
      constTerm,
      lml: dataFit + complexity + constTerm,
    };
  }

  function fitAndPredictGP(trainPoints, testTimes, rawParams) {
    if (!Array.isArray(trainPoints) || trainPoints.length < 2) {
      throw new Error('São necessários pelo menos 2 pontos de treino para ajustar o GP.');
    }
    const p = validateGPParams(rawParams);
    const times = trainPoints.map((pt) => Number(pt.time));
    const y = trainPoints.map((pt) => Number(pt.rv));
    const sdrvs = trainPoints.map((pt) => Number(pt.sdrv));
    const n = times.length;

    const K = buildTrainCovMatrix(times, sdrvs, p, 1e-8);
    const L = choleskyDecompose(K);
    const { alpha, dataFit, complexity, constTerm, lml } = computeLmlFromL(L, y);

    // Previsão nos pontos de teste
    const tList = Array.isArray(testTimes) ? testTimes : [];
    const Kstar = buildCrossCovMatrix(tList, times, p);
    const mean = new Array(tList.length).fill(0);
    const sd = new Array(tList.length).fill(0);
    const obsSd = new Array(tList.length).fill(0);
    const baseVar = (p.kernelType === 'white' ? 0 : p.eta1 * p.eta1) + p.jitter * p.jitter;

    for (let i = 0; i < tList.length; i++) {
      let mu = 0;
      const kVec = Kstar[i];
      for (let j = 0; j < n; j++) mu += kVec[j] * alpha[j];
      mean[i] = mu;

      // Resolve L v = kVec
      const v = new Array(n).fill(0);
      for (let r = 0; r < n; r++) {
        let s = kVec[r];
        for (let c = 0; c < r; c++) s -= L[r][c] * v[c];
        v[r] = s / L[r][r];
      }
      let v2 = 0;
      for (let r = 0; r < n; r++) v2 += v[r] * v[r];

      const kssLatent = p.kernelType === 'white' ? p.eta1 * p.eta1 : p.eta1 * p.eta1;
      const latentVar = Math.max(0, kssLatent - v2);
      const totalVar = Math.max(0, baseVar + (p.kernelType === 'white' ? p.eta1 * p.eta1 : 0) - v2);
      sd[i] = Math.sqrt(latentVar);
      obsSd[i] = Math.sqrt(totalVar);
    }

    // Resíduos no treino (usando K_latente(t_i, t_j) sem s² e σ_n²)
    const KtrainLatent = buildCrossCovMatrix(times, times, p);
    const trainPred = new Array(n).fill(0);
    const trainResiduals = new Array(n).fill(0);
    let sqErr = 0;
    let chi2 = 0;
    for (let i = 0; i < n; i++) {
      let mu = 0;
      for (let j = 0; j < n; j++) mu += KtrainLatent[i][j] * alpha[j];
      trainPred[i] = mu;
      const res = y[i] - mu;
      trainResiduals[i] = res;
      sqErr += res * res;
      const varTot = sdrvs[i] * sdrvs[i] + p.jitter * p.jitter;
      chi2 += (res * res) / Math.max(1e-9, varTot);
    }

    return {
      params: p,
      mean,
      sd,
      obsSd,
      lml,
      dataFit,
      complexity,
      constTerm,
      trainPred,
      trainResiduals,
      trainRms: Math.sqrt(sqErr / n),
      chi2Red: chi2 / Math.max(1, n - 1),
    };
  }

  function evaluateBlockHoldout(seriesPoints, blockStart, blockEnd, rawParams) {
    if (!Array.isArray(seriesPoints) || seriesPoints.length < 6) {
      throw new Error('Série insuficiente para validação por bloco temporal.');
    }
    const start = Number(blockStart);
    const end = Number(blockEnd);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new Error('Intervalo do bloco oculto inválido (fim deve ser maior que início).');
    }
    const p = validateGPParams(rawParams);
    const train = [];
    const holdout = [];
    for (const pt of seriesPoints) {
      if (pt.time >= start && pt.time <= end) {
        holdout.push(pt);
      } else {
        train.push(pt);
      }
    }
    if (train.length < 4) {
      throw new Error('O bloco oculto removeu pontos demais; mantenha pelo menos 4 pontos no treino.');
    }
    if (holdout.length === 0) {
      throw new Error('O bloco oculto não contém observações; ajuste início ou largura.');
    }

    const holdTimes = holdout.map((pt) => pt.time);
    const gpFit = fitAndPredictGP(train, holdTimes, p);
    const whiteParams = Object.assign({}, p, { kernelType: 'white' });
    const whiteFit = fitAndPredictGP(train, holdTimes, whiteParams);

    let gpSq = 0;
    let whiteSq = 0;
    let gpNll = 0;
    let whiteNll = 0;
    let covCount = 0;

    for (let i = 0; i < holdout.length; i++) {
      const y = holdout[i].rv;
      const errGp = y - gpFit.mean[i];
      const varGp = gpFit.obsSd[i] * gpFit.obsSd[i] + holdout[i].sdrv * holdout[i].sdrv;
      gpSq += errGp * errGp;
      gpNll += 0.5 * (Math.log(2 * Math.PI * varGp) + (errGp * errGp) / varGp);
      if (Math.abs(errGp) <= 1.96 * Math.sqrt(varGp)) covCount++;

      const errW = y - whiteFit.mean[i];
      const varW = whiteFit.obsSd[i] * whiteFit.obsSd[i] + holdout[i].sdrv * holdout[i].sdrv;
      whiteSq += errW * errW;
      whiteNll += 0.5 * (Math.log(2 * Math.PI * varW) + (errW * errW) / varW);
    }

    return {
      blockStart: start,
      blockEnd: end,
      trainCount: train.length,
      holdoutCount: holdout.length,
      trainPoints: train,
      holdoutPoints: holdout,
      holdoutPreds: gpFit.mean,
      holdoutSd: gpFit.sd,
      holdoutObsSd: gpFit.obsSd,
      gpRmse: Math.sqrt(gpSq / holdout.length),
      whiteRmse: Math.sqrt(whiteSq / holdout.length),
      gpNll: gpNll / holdout.length,
      whiteNll: whiteNll / holdout.length,
      coverage95: covCount / holdout.length,
    };
  }

  function fitSinusoidOLS(times, y, period) {
    let s11 = 0;
    let s12 = 0;
    let s22 = 0;
    let b1 = 0;
    let b2 = 0;
    const w = (2 * Math.PI) / period;
    for (let i = 0; i < times.length; i++) {
      const sn = Math.sin(w * times[i]);
      const cs = Math.cos(w * times[i]);
      s11 += sn * sn;
      s12 += sn * cs;
      s22 += cs * cs;
      b1 += sn * y[i];
      b2 += cs * y[i];
    }
    const det = s11 * s22 - s12 * s12;
    if (Math.abs(det) < 1e-12) return { a: 0, b: 0, K: 0 };
    const a = (s22 * b1 - s12 * b2) / det;
    const b = (-s12 * b1 + s11 * b2) / det;
    return { a, b, K: Math.hypot(a, b) };
  }

  function testSignalRecovery(seriesPoints, planetParams, rawGpParams) {
    const p = validateGPParams(rawGpParams);
    const trueK = Number(planetParams.K || 0);
    const period = Number(planetParams.P || 14);
    if (!Number.isFinite(period) || period <= 0) {
      throw new Error('Período do sinal injetado deve ser finito e positivo.');
    }

    const times = seriesPoints.map((pt) => pt.time);
    const y = seriesPoints.map((pt) => pt.rv);
    const sdrvs = seriesPoints.map((pt) => pt.sdrv);
    const n = times.length;

    const Kmat = buildTrainCovMatrix(times, sdrvs, p, 1e-8);
    const L = choleskyDecompose(Kmat);
    const gpOnly = computeLmlFromL(L, y);

    // Generalized least squares: beta = (X^T K^-1 X)^-1 X^T K^-1 y
    const w = (2 * Math.PI) / period;
    const x1 = times.map((t) => Math.sin(w * t));
    const x2 = times.map((t) => Math.cos(w * t));
    const kInvX1 = choleskySolve(L, x1);
    const kInvX2 = choleskySolve(L, x2);

    let m11 = 0;
    let m12 = 0;
    let m22 = 0;
    let r1 = 0;
    let r2 = 0;
    for (let i = 0; i < n; i++) {
      m11 += x1[i] * kInvX1[i];
      m12 += x1[i] * kInvX2[i];
      m22 += x2[i] * kInvX2[i];
      r1 += x1[i] * gpOnly.alpha[i];
      r2 += x2[i] * gpOnly.alpha[i];
    }
    const det = m11 * m22 - m12 * m12;
    const beta1 = Math.abs(det) > 1e-12 ? (m22 * r1 - m12 * r2) / det : 0;
    const beta2 = Math.abs(det) > 1e-12 ? (-m12 * r1 + m11 * r2) / det : 0;
    const recoveredK = Math.hypot(beta1, beta2);
    const yRes = y.map((val, i) => val - (beta1 * x1[i] + beta2 * x2[i]));
    const joint = computeLmlFromL(L, yRes);

    // Quanto do sinal sobrevive nos resíduos depois de ajustar o GP puro
    const gpFit = fitAndPredictGP(seriesPoints, [], p);
    const resSin = fitSinusoidOLS(times, gpFit.trainResiduals, period);
    const absorbedFraction = trueK > 0 ? Math.max(0, Math.min(1, 1 - resSin.K / trueK)) : 0;

    return {
      trueK,
      period,
      beta1,
      beta2,
      recoveredK,
      recoveryError: Math.abs(recoveredK - trueK),
      lmlGPOnly: gpOnly.lml,
      lmlJoint: joint.lml,
      deltaLml: joint.lml - gpOnly.lml,
      residualK: resSin.K,
      absorbedFraction,
    };
  }

  function sweepLengthscale(trainPoints, rawParams, eta2Grid) {
    const p = validateGPParams(rawParams);
    const grid = Array.isArray(eta2Grid) && eta2Grid.length > 0
      ? eta2Grid
      : [1.5, 3, 5, 8, 12, 18, 26, 35, 42.6, 55, 70, 90, 120, 160];
    const times = trainPoints.map((pt) => pt.time);
    const y = trainPoints.map((pt) => pt.rv);
    const sdrvs = trainPoints.map((pt) => pt.sdrv);

    return grid.map((eta2) => {
      const curr = Object.assign({}, p, { eta2 });
      const K = buildTrainCovMatrix(times, sdrvs, curr, 1e-8);
      const L = choleskyDecompose(K);
      const out = computeLmlFromL(L, y);
      return {
        eta2,
        lml: out.lml,
        dataFit: out.dataFit,
        complexity: out.complexity,
        constTerm: out.constTerm,
      };
    });
  }

  function auditNotebook2022Kernel(trainPoints, rawParams) {
    const p = validateGPParams(rawParams);
    const times = trainPoints.map((pt) => pt.time);
    const y = trainPoints.map((pt) => pt.rv);
    const sdrvs = trainPoints.map((pt) => pt.sdrv);
    const n = times.length;

    function evalBuggy(sVal) {
      const K = Array.from({ length: n }, () => new Array(n).fill(0));
      for (let i = 0; i < n; i++) {
        for (let j = i; j < n; j++) {
          const dt = times[i] - times[j];
          const seTerm = (dt * dt) / (2 * p.eta2 * p.eta2);
          const sTerm = Math.sin((Math.PI * dt) / p.eta3);
          const perTerm = (2 * sTerm * sTerm) / (p.eta4 * p.eta4);
          // Defeitos históricos de 2022: eta1 linear e s² omitido!
          let v = p.eta1 * Math.exp(-seTerm - perTerm);
          if (i === j) v += sdrvs[i] * sdrvs[i] + 1e-8;
          K[i][j] = v;
          K[j][i] = v;
        }
      }
      void sVal;
      const L = choleskyDecompose(K);
      return computeLmlFromL(L, y).lml;
    }

    function evalCorrect(sVal) {
      const curr = Object.assign({}, p, { jitter: sVal, kernelType: 'qp' });
      const K = buildTrainCovMatrix(times, sdrvs, curr, 1e-8);
      const L = choleskyDecompose(K);
      return computeLmlFromL(L, y).lml;
    }

    const lowS = 0.5;
    const highS = 5.0;
    const bugLow = evalBuggy(lowS);
    const bugHigh = evalBuggy(highS);
    const okLow = evalCorrect(lowS);
    const okHigh = evalCorrect(highS);

    return {
      lowS,
      highS,
      bugLmlLow: bugLow,
      bugLmlHigh: bugHigh,
      bugDeltaLml: Math.abs(bugHigh - bugLow),
      correctLmlLow: okLow,
      correctLmlHigh: okHigh,
      correctDeltaLml: Math.abs(okHigh - okLow),
    };
  }

  const api = {
    validateGPParams,
    choleskyDecompose,
    choleskySolve,
    choleskyLogDet,
    kernelValue,
    generateSyntheticRVSeries,
    fitAndPredictGP,
    evaluateBlockHoldout,
    testSignalRecovery,
    sweepLengthscale,
    auditNotebook2022Kernel,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.D08Model = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
