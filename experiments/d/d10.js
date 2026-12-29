(function (root) {
  'use strict';


  const BRIGHTNESS_BINS = [
    { id: 'b1', label: 'r < 17,5', min: -Infinity, max: 17.5 },
    { id: 'b2', label: '17,5–19,0', min: 17.5, max: 19.0 },
    { id: 'b3', label: '19,0–20,5', min: 19.0, max: 20.5 },
    { id: 'b4', label: 'r ≥ 20,5', min: 20.5, max: Infinity },
  ];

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

  function median(arr) {
    if (!arr.length) return NaN;
    const s = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 === 0 ? 0.5 * (s[mid - 1] + s[mid]) : s[mid];
  }

  function generatePhotometricCatalog(options) {
    const opts = options || {};
    const n = opts.n !== undefined ? opts.n : 800;
    const seed = opts.seed !== undefined ? opts.seed : 2026;
    const sentinelFrac = opts.sentinelFrac !== undefined ? Number(opts.sentinelFrac) : 0.02;
    const duplicateCount = opts.duplicateCount !== undefined ? opts.duplicateCount : 8;
    const qsoContamFrac = opts.qsoContamFrac !== undefined ? Number(opts.qsoContamFrac) : 0;

    if (!Number.isInteger(n) || n < 60) {
      throw new Error('O tamanho do catálogo n deve ser inteiro >= 60.');
    }

    const u = mulberry32(seed);
    const g = makeGaussianRng(seed + 7919);
    const rows = [];
    const nQso = Math.floor(n * Math.max(0, Math.min(0.4, qsoContamFrac)));

    for (let i = 0; i < n; i++) {
      const isQso = i < nQso;
      const objid = `12376${String(1000000 + i)}`;
      const r = 15.8 + u() * 6.0; // [15.8, 21.8]
      const magErr = 0.02 + 0.018 * Math.exp(Math.max(0, r - 17.0) * 0.62);

      let z;
      let ug;
      let gr;
      let ri;
      let iz;
      if (isQso) {
        z = Math.max(0.6, Math.min(2.4, 0.9 + u() * 1.4));
        ug = 0.25 + 0.2 * Math.sin(z * 2) + magErr * g();
        gr = 0.20 + 0.15 * Math.cos(z * 3) + magErr * g();
        ri = 0.15 + 0.10 * z + magErr * g();
        iz = 0.10 + 0.08 * z + magErr * g();
      } else {
        const faintExcess = Math.max(0, r - 19.0);
        const zBase = 0.04 + 0.135 * (r - 15.8) + 0.055 * Math.pow(faintExcess, 1.65);
        const scatter = 0.02 + 0.014 * Math.max(0, r - 18.2);
        z = Math.max(0.01, Math.min(1.45, zBase + scatter * g()));

        ug = 0.95 + 1.15 * z + 0.30 * Math.sin(2.5 * z) + magErr * 1.4 * g();
        gr = 0.45 + 1.45 * z + 0.32 * Math.tanh((z - 0.35) * 4) + magErr * g();
        ri = 0.25 + 0.92 * z + 0.40 * Math.tanh((z - 0.65) * 5) + magErr * g();
        iz = 0.15 + 0.42 * z + magErr * g();

        // Degenerescência fotométrica no regime fraco (outliers catastróficos ocasionais)
        if (r >= 20.5 && u() < 0.14) {
          gr -= 0.55;
          ri -= 0.35;
        }
      }

      const row = {
        objid,
        class: isQso ? 'QSO' : 'GALAXY',
        r,
        u: r + gr + ug,
        g: r + gr,
        i: r - ri,
        zMag: r - ri - iz,
        ug,
        gr,
        ri,
        iz,
        z,
      };

      // Injetar sentinelas -9999.0 para auditoria de saneamento
      if (sentinelFrac > 0 && u() < sentinelFrac) {
        row.ug = -9999.0;
        row.u = -9999.0;
      }

      rows.push(row);
    }

    // Inserir duplicatas explícitas de objid (priorizando galáxias para auditar deduplicação)
    const dupStart = Math.min(nQso, Math.max(0, rows.length - 1));
    const dupN = Math.max(0, Math.min(rows.length - dupStart, Math.floor(duplicateCount)));
    for (let i = 0; i < dupN; i++) {
      rows.push(Object.assign({}, rows[dupStart + i]));
    }

    return rows;
  }

  function sanitizeCatalog(rows, options) {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error('Catálogo vazio para saneamento.');
    }
    const opts = options || {};
    const removeSentinels = opts.removeSentinels !== false;
    const deduplicate = opts.deduplicate !== false;
    const galaxiesOnly = opts.galaxiesOnly !== false;

    const seen = new Set();
    const clean = [];
    let removedSentinels = 0;
    let removedDuplicates = 0;
    let removedNonGalaxy = 0;

    for (const row of rows) {
      if (galaxiesOnly && row.class !== 'GALAXY') {
        removedNonGalaxy++;
        continue;
      }
      if (removeSentinels) {
        const hasSent = [row.r, row.ug, row.gr, row.ri, row.iz, row.z].some(
          (v) => !Number.isFinite(v) || v <= -999
        );
        if (hasSent) {
          removedSentinels++;
          continue;
        }
      }
      if (deduplicate) {
        if (seen.has(row.objid)) {
          removedDuplicates++;
          continue;
        }
        seen.add(row.objid);
      }
      clean.push(row);
    }

    return { clean, removedSentinels, removedDuplicates, removedNonGalaxy };
  }

  function splitCatalog(rows, options) {
    if (!Array.isArray(rows) || rows.length < 40) {
      throw new Error('São necessários pelo menos 40 registros para dividir treino e teste.');
    }
    const opts = options || {};
    const mode = opts.mode || 'faint_holdout';
    const rCut = opts.rCut !== undefined ? Number(opts.rCut) : 19.5;
    const trainFrac = opts.trainFrac !== undefined ? Number(opts.trainFrac) : 0.75;
    const seed = opts.seed !== undefined ? opts.seed : 42;

    if (!['random', 'faint_holdout'].includes(mode)) {
      throw new Error(`Modo de partição inválido: "${mode}".`);
    }

    let train = [];
    let test = [];

    if (mode === 'faint_holdout') {
      if (!Number.isFinite(rCut)) throw new Error('Corte de magnitude r_cut inválido.');
      for (const row of rows) {
        if (row.r <= rCut) train.push(row);
        else test.push(row);
      }
    } else {
      const idx = Array.from({ length: rows.length }, (_, i) => i);
      const u = mulberry32(seed);
      for (let i = idx.length - 1; i > 0; i--) {
        const j = Math.floor(u() * (i + 1));
        const tmp = idx[i];
        idx[i] = idx[j];
        idx[j] = tmp;
      }
      const cut = Math.floor(rows.length * trainFrac);
      train = idx.slice(0, cut).map((i) => rows[i]);
      test = idx.slice(cut).map((i) => rows[i]);
    }

    if (train.length < 20 || test.length < 20) {
      throw new Error(`Partição inválida (treino=${train.length}, teste=${test.length}). Ajuste r_cut ou o tamanho do catálogo.`);
    }

    return { mode, rCut, train, test };
  }

  function solveLinearSystem(A, b) {
    const n = b.length;
    const M = A.map((row, i) => row.slice().concat([b[i]]));
    for (let col = 0; col < n; col++) {
      let piv = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      }
      if (Math.abs(M[piv][col]) < 1e-12) {
        throw new Error('Sistema linear singular no ajuste Ridge.');
      }
      if (piv !== col) {
        const tmp = M[col];
        M[col] = M[piv];
        M[piv] = tmp;
      }
      const pv = M[col][col];
      for (let r = col + 1; r < n; r++) {
        const f = M[r][col] / pv;
        for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
      }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) {
      let s = M[r][n];
      for (let c = r + 1; c < n; c++) s -= M[r][c] * x[c];
      x[r] = s / M[r][r];
    }
    return x;
  }

  function extractFeatures(row, leakTargetColumn) {
    const base = [row.r, row.ug, row.gr, row.ri, row.iz];
    if (leakTargetColumn) base.push(row.z);
    return base;
  }

  function fitAndPredictAll(train, test, options) {
    const opts = options || {};
    const k = opts.k !== undefined ? opts.k : 9;
    const ridgeLambda = opts.ridgeLambda !== undefined ? Number(opts.ridgeLambda) : 0.05;
    const leakTargetColumn = Boolean(opts.leakTargetColumn);

    const featureNames = leakTargetColumn
      ? ['r', 'u−g', 'g−r', 'r−i', 'i−z', 'z_alvo (VAZADO!)']
      : ['r', 'u−g', 'g−r', 'r−i', 'i−z'];
    const d = featureNames.length;

    const XtrRaw = train.map((r) => extractFeatures(r, leakTargetColumn));
    const yTr = train.map((r) => r.z);
    const XteRaw = test.map((r) => extractFeatures(r, leakTargetColumn));

    // Normalização z-score ajustada ESTRITAMENTE no treino
    const means = new Array(d).fill(0);
    const stds = new Array(d).fill(0);
    for (let j = 0; j < d; j++) {
      let s = 0;
      for (let i = 0; i < train.length; i++) s += XtrRaw[i][j];
      means[j] = s / train.length;
      let v = 0;
      for (let i = 0; i < train.length; i++) {
        const df = XtrRaw[i][j] - means[j];
        v += df * df;
      }
      stds[j] = Math.max(1e-6, Math.sqrt(v / train.length));
    }

    const scale = (row) => row.map((val, j) => (val - means[j]) / stds[j]);
    const Xtr = XtrRaw.map(scale);
    const Xte = XteRaw.map(scale);

    // 1. Baseline constante (mediana do treino)
    const constVal = median(yTr);
    const predConstant = test.map(() => constVal);

    // 2. Ridge regression (intercepto não penalizado)
    const p = d + 1;
    const XtX = Array.from({ length: p }, () => new Array(p).fill(0));
    const Xty = new Array(p).fill(0);
    for (let i = 0; i < Xtr.length; i++) {
      const vec = [1].concat(Xtr[i]);
      for (let a = 0; a < p; a++) {
        Xty[a] += vec[a] * yTr[i];
        for (let b = 0; b < p; b++) XtX[a][b] += vec[a] * vec[b];
      }
    }
    for (let a = 1; a < p; a++) XtX[a][a] += ridgeLambda;
    const weights = solveLinearSystem(XtX, Xty);
    const predRidge = Xte.map((x) => {
      let y = weights[0];
      for (let j = 0; j < d; j++) y += weights[j + 1] * x[j];
      return y;
    });

    // 3. k-NN regressão (não extrapola além da faixa de treino)
    const kEff = Math.max(1, Math.min(k, Xtr.length));
    const predKnn = Xte.map((xq) => {
      const dists = Xtr.map((xt, i) => {
        let s = 0;
        for (let j = 0; j < d; j++) {
          const df = xq[j] - xt[j];
          s += df * df;
        }
        return { d2: s, y: yTr[i] };
      });
      dists.sort((a, b) => a.d2 - b.d2);
      let num = 0;
      let den = 0;
      for (let m = 0; m < kEff; m++) {
        const w = 1 / (Math.sqrt(dists[m].d2) + 1e-3);
        num += w * dists[m].y;
        den += w;
      }
      return num / den;
    });

    return {
      featureNames,
      leakageActive: leakTargetColumn,
      constantValue: constVal,
      preds: {
        constant: predConstant,
        ridge: predRidge,
        knn: predKnn,
      },
    };
  }

  function computeMetrics(rows, preds) {
    if (!rows.length) {
      return { count: 0, maeMedian: NaN, nmad: NaN, bias: NaN, outlierFrac: NaN };
    }
    const absErr = [];
    const normAbsErr = [];
    const signedErr = [];
    let outliers = 0;

    for (let i = 0; i < rows.length; i++) {
      const zt = rows[i].z;
      const zp = preds[i];
      const dz = zp - zt;
      const nz = Math.abs(dz) / (1 + zt);
      absErr.push(Math.abs(dz));
      normAbsErr.push(nz);
      signedErr.push(dz);
      if (nz > 0.15) outliers++;
    }

    return {
      count: rows.length,
      maeMedian: median(absErr),
      nmad: 1.4826 * median(normAbsErr),
      bias: median(signedErr),
      outlierFrac: outliers / rows.length,
    };
  }

  function evaluateByBins(testRows, preds, bins) {
    const binList = bins || BRIGHTNESS_BINS;
    const overall = computeMetrics(testRows, preds);
    const byBin = binList.map((bin) => {
      const rSub = [];
      const pSub = [];
      for (let i = 0; i < testRows.length; i++) {
        if (testRows[i].r >= bin.min && testRows[i].r < bin.max) {
          rSub.push(testRows[i]);
          pSub.push(preds[i]);
        }
      }
      return Object.assign({ id: bin.id, label: bin.label }, computeMetrics(rSub, pSub));
    });
    return { overall, bins: byBin };
  }

  const api = {
    BRIGHTNESS_BINS,
    generatePhotometricCatalog,
    sanitizeCatalog,
    splitCatalog,
    fitAndPredictAll,
    evaluateByBins,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.D10Model = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
