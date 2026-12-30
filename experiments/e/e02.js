(function (root) {
  'use strict';

  const PRESETS = {
    uniform: {
      id: 'uniform',
      label: 'Retângulo uniforme (L/2)',
      L: 6,
      wA: 10,
      wB: 10,
      morph: 0,
    },
    tri_right: {
      id: 'tri_right',
      label: 'Triângulo à direita (2L/3)',
      L: 6,
      wA: 0,
      wB: 10,
      morph: 1,
    },
    tri_left: {
      id: 'tri_left',
      label: 'Triângulo à esquerda (L/3)',
      L: 6,
      wA: 10,
      wB: 0,
      morph: 0,
    },
    trapezoid: {
      id: 'trapezoid',
      label: 'Trapézio assimétrico (1:3)',
      L: 6,
      wA: 4,
      wB: 12,
      morph: 0.67,
    },
  };

  function validateParams({ L, wA, wB }) {
    if (!Number.isFinite(L) || !Number.isFinite(wA) || !Number.isFinite(wB)) {
      throw new Error('Vão L e intensidades wA, wB devem ser números finitos.');
    }
    if (L <= 0) {
      throw new Error('O vão L da viga deve ser estritamente positivo.');
    }
    if (wA < 0 || wB < 0) {
      throw new Error('As intensidades wA e wB não podem ser negativas neste modelo.');
    }
    if (wA + wB <= 0) {
      throw new Error('Pelo menos uma extremidade deve ter carga positiva (wA + wB > 0) para definir o centroide.');
    }
  }

  function morphUniformToTriangle(morph, w0 = 10, keepConstantResultant = false) {
    if (!Number.isFinite(morph) || morph < 0 || morph > 1) {
      throw new Error('O parâmetro de transição morph deve estar no intervalo [0, 1].');
    }
    if (!Number.isFinite(w0) || w0 <= 0) {
      throw new Error('A intensidade base w0 deve ser finita e positiva.');
    }
    if (keepConstantResultant) {
      return {
        wA: w0 * (1 - morph),
        wB: w0 * (1 + morph),
      };
    }
    return {
      wA: w0 * (1 - morph),
      wB: w0,
    };
  }

  function integrateNumeric(params, n = 200) {
    validateParams(params);
    if (!Number.isInteger(n) || n < 2 || n % 2 !== 0) {
      throw new Error('O número de subintervalos n para Simpson 1/3 deve ser inteiro par >= 2.');
    }
    const { L, wA, wB } = params;
    const h = L / n;
    const wAt = (x) => wA + ((wB - wA) * x) / L;

    let sumW = 0;
    let sumXW = 0;
    for (let i = 0; i <= n; i++) {
      const x = i * h;
      const w = wAt(x);
      const weight = (i === 0 || i === n) ? 1 : (i % 2 === 1 ? 4 : 2);
      sumW += weight * w;
      sumXW += weight * x * w;
    }

    const resultant = (h / 3) * sumW;
    const firstMoment = (h / 3) * sumXW;
    const xBar = firstMoment / resultant;
    return { resultant, firstMoment, xBar };
  }

  function evaluateInternalForces(params, x) {
    validateParams(params);
    if (!Number.isFinite(x) || x < -1e-12 || x > params.L + 1e-12) {
      throw new Error('A posição x deve ser finita e estar dentro do vão [0, L].');
    }
    const { L, wA, wB } = params;
    const xc = Math.min(Math.max(x, 0), L);
    const slope = (wB - wA) / L;
    const w = wA + slope * xc;

    const rA = (L * (2 * wA + wB)) / 6;
    const rB = (L * (wA + 2 * wB)) / 6;
    const resultant = 0.5 * (wA + wB) * L;
    const xBar = (L * (wA + 2 * wB)) / (3 * (wA + wB));

    const shearDist = rA - wA * xc - 0.5 * slope * xc * xc;
    const momentDist = rA * xc - 0.5 * wA * xc * xc - (slope * xc * xc * xc) / 6;

    const eps = 1e-12;
    let shearEquiv;
    let momentEquiv;
    if (xc < xBar - eps) {
      shearEquiv = rA;
      momentEquiv = rA * xc;
    } else if (xc > xBar + eps) {
      shearEquiv = -rB;
      momentEquiv = rB * (L - xc);
    } else {
      shearEquiv = 0.5 * (rA - rB);
      momentEquiv = rA * xBar;
    }

    return {
      x: xc,
      w,
      shearDist,
      momentDist,
      shearEquiv,
      momentEquiv,
      shearEquivLeft: rA,
      shearEquivRight: -rB,
      resultant,
      xBar,
    };
  }

  function computeTrapezoidalLoad(params) {
    validateParams(params);
    const { L, wA, wB } = params;
    const resultant = 0.5 * (wA + wB) * L;
    const firstMoment = (L * L * (wA + 2 * wB)) / 6;
    const xBar = firstMoment / resultant;
    const xBarFraction = xBar / L;
    const distFromHeavyEnd = (wB >= wA) ? (L - xBar) : xBar;

    const rA = (L * (2 * wA + wB)) / 6;
    const rB = (L * (wA + 2 * wB)) / 6;
    const rAEquiv = resultant * (1 - xBar / L);
    const rBEquiv = resultant * (xBar / L);

    const slope = (wB - wA) / L;
    let xMaxMomentDist;
    if (Math.abs(slope) < 1e-12) {
      xMaxMomentDist = L / 2;
    } else {
      const disc = Math.max(0, wA * wA + 2 * slope * rA);
      xMaxMomentDist = (-wA + Math.sqrt(disc)) / slope;
    }

    const atMax = evaluateInternalForces({ L, wA, wB }, xMaxMomentDist);
    const maxMomentDist = atMax.momentDist;
    const maxMomentEquiv = rAEquiv * xBar;
    const momentRatio = maxMomentEquiv / maxMomentDist;
    const maxShearAbs = Math.max(Math.abs(rA), Math.abs(rB));

    const numericCheck = integrateNumeric({ L, wA, wB }, 200);
    const resultantDiff = Math.abs(resultant - numericCheck.resultant);
    const xBarDiff = Math.abs(xBar - numericCheck.xBar);

    return {
      L,
      wA,
      wB,
      resultant,
      firstMoment,
      xBar,
      xBarFraction,
      distFromHeavyEnd,
      rA,
      rB,
      rAEquiv,
      rBEquiv,
      xMaxMomentDist,
      maxMomentDist,
      maxMomentEquiv,
      momentRatio,
      maxShearAbs,
      numericCheck,
      resultantDiff,
      xBarDiff,
    };
  }

  function sampleBeamDiagrams(params, steps = 120) {
    validateParams(params);
    if (!Number.isInteger(steps) || steps < 2) {
      throw new Error('O número de passos da amostragem deve ser inteiro >= 2.');
    }
    const summary = computeTrapezoidalLoad(params);
    const { L, xBar, xMaxMomentDist } = summary;
    const xs = new Set();
    for (let i = 0; i <= steps; i++) {
      xs.add((L * i) / steps);
    }
    const delta = Math.min(1e-6, L * 1e-6);
    xs.add(0);
    if (xBar - delta > 0) xs.add(xBar - delta);
    xs.add(xBar);
    if (xBar + delta < L) xs.add(xBar + delta);
    if (xMaxMomentDist > 0 && xMaxMomentDist < L) xs.add(xMaxMomentDist);
    xs.add(L);

    return Array.from(xs)
      .sort((a, b) => a - b)
      .map((x) => evaluateInternalForces(params, x));
  }

  const COMPLEX_PRESETS = {
    mista_pontual_momento: {
      id: 'mista_pontual_momento',
      label: 'Mista (trapézio + P + M₀)',
      L: 6.0,
      xB: 6.0,
      profile: 'partial',
      splitX: 4.2,
      wA: 6,
      wB: 14,
      pointP: 22,
      pointX: 4.5,
      momentM0: 18,
      momentX: 2.0,
      morph: 0,
    },
    escada_2017: {
      id: 'escada_2017',
      label: 'Escada 2017 (degraus)',
      L: 3.65,
      xB: 3.65,
      profile: 'stepped',
      splitX: 1.25,
      wA: 6.55,
      wB: 10.23,
      pointP: 0,
      pointX: 1.25,
      momentM0: 0,
      momentX: 1.8,
      morph: 0,
    },
    balanco_rm: {
      id: 'balanco_rm',
      label: 'Viga em balanço',
      L: 6.0,
      xB: 4.2,
      profile: 'linear',
      splitX: 4.2,
      wA: 8,
      wB: 8,
      pointP: 15,
      pointX: 6.0,
      momentM0: 0,
      momentX: 2.0,
      morph: 0,
    },
    parabolica_arco: {
      id: 'parabolica_arco',
      label: 'Carga parabólica',
      L: 8.0,
      xB: 8.0,
      profile: 'parabolic',
      splitX: 4.0,
      wA: 4,
      wB: 18,
      pointP: 0,
      pointX: 4.0,
      momentM0: 0,
      momentX: 4.0,
      morph: 0,
    },
    trapezio_classico: {
      id: 'trapezio_classico',
      label: 'Trapézio clássico',
      L: 6.0,
      xB: 6.0,
      profile: 'linear',
      splitX: 3.0,
      wA: 4,
      wB: 12,
      pointP: 0,
      pointX: 3.0,
      momentM0: 0,
      momentX: 3.0,
      morph: 0.67,
    },
  };

  function validateComplexParams(cfg) {
    if (!cfg || typeof cfg !== 'object') {
      throw new Error('Configuração de carga complexa inválida.');
    }
    const { L, xB, profile, splitX, wA, wB, pointP, pointX, momentM0, momentX } = cfg;
    for (const [k, v] of Object.entries({ L, xB, splitX, wA, wB, pointP, pointX, momentM0, momentX })) {
      if (!Number.isFinite(v)) {
        throw new Error(`Parâmetro "${k}" deve ser um número finito.`);
      }
    }
    if (L <= 0) {
      throw new Error('O vão total L deve ser estritamente positivo.');
    }
    if (xB <= 0 || xB > L + 1e-12) {
      throw new Error('A posição do apoio B (x_B) deve estar em (0, L].');
    }
    if (!['linear', 'stepped', 'partial', 'parabolic'].includes(profile)) {
      throw new Error(`Perfil de carga desconhecido: ${profile}.`);
    }
    if ((profile === 'stepped' || profile === 'partial') && (splitX <= 0 || splitX > L + 1e-12)) {
      throw new Error('A posição de transição x_div deve estar em (0, L].');
    }
    if (wA < 0 || wB < 0 || pointP < 0) {
      throw new Error('As cargas wA, wB e P não podem ser negativas.');
    }
    if (pointX < -1e-12 || pointX > L + 1e-12) {
      throw new Error('A posição da carga pontual x_P deve estar em [0, L].');
    }
    if (momentX < -1e-12 || momentX > L + 1e-12) {
      throw new Error('A posição do binário x_M deve estar em [0, L].');
    }
    if (wA + wB + pointP + Math.abs(momentM0) <= 0) {
      throw new Error('Informe ao menos uma ação não nula (distribuída, pontual ou binário).');
    }
  }

  function loadIntensityAt(cfg, x) {
    const { L, profile, splitX, wA, wB } = cfg;
    const xc = Math.min(Math.max(x, 0), L);
    if (profile === 'linear') {
      return wA + ((wB - wA) * xc) / L;
    }
    if (profile === 'stepped') {
      return xc <= splitX + 1e-12 ? wA : wB;
    }
    if (profile === 'partial') {
      return xc <= splitX + 1e-12 ? wA + ((wB - wA) * xc) / splitX : 0;
    }
    // parabolic: base wA + arch bulge wB peaking at L/2
    const u = xc / L;
    return wA + wB * 4 * u * (1 - u);
  }

  function integrateSegmentSimpson(fn, a, b, n = 40) {
    if (b <= a + 1e-15) return 0;
    const steps = n % 2 === 0 ? n : n + 1;
    const h = (b - a) / steps;
    let sum = 0;
    for (let i = 0; i <= steps; i++) {
      const s = a + i * h;
      const wt = (i === 0 || i === steps) ? 1 : (i % 2 === 1 ? 4 : 2);
      sum += wt * fn(s);
    }
    return (h / 3) * sum;
  }

  function integrateDistMoment(cfg, xEnd, nSeg = 80) {
    const x = Math.min(Math.max(xEnd, 0), cfg.L);
    if (x <= 1e-15) return { wInt: 0, mIntFrom0: 0 };
    const { profile, splitX, L, wA, wB } = cfg;
    const evalPiece = (s) => {
      if (profile === 'linear') return wA + ((wB - wA) * s) / L;
      if (profile === 'stepped') return s < splitX ? wA : wB;
      if (profile === 'partial') return s <= splitX ? wA + ((wB - wA) * s) / splitX : 0;
      const u = s / L;
      return wA + wB * 4 * u * (1 - u);
    };
    const breaks = [0];
    if ((profile === 'stepped' || profile === 'partial') && splitX > 1e-12 && splitX < x - 1e-12) {
      breaks.push(splitX);
    }
    breaks.push(x);

    let wInt = 0;
    let mIntFrom0 = 0;
    for (let k = 0; k < breaks.length - 1; k++) {
      const a = breaks[k];
      const b = breaks[k + 1];
      const segN = Math.max(12, Math.round(nSeg * ((b - a) / Math.max(cfg.L, 1e-9))) * 2);
      if (profile === 'stepped') {
        const wConst = (0.5 * (a + b)) < splitX ? wA : wB;
        wInt += wConst * (b - a);
        mIntFrom0 += wConst * 0.5 * (b * b - a * a);
      } else {
        wInt += integrateSegmentSimpson((s) => evalPiece(s), a, b, segN);
        mIntFrom0 += integrateSegmentSimpson((s) => s * evalPiece(s), a, b, segN);
      }
    }
    return { wInt, mIntFrom0 };
  }

  function computeGlobalReactions(cfg) {
    const dist = integrateDistMoment(cfg, cfg.L, 120);
    const totalVertical = dist.wInt + cfg.pointP;
    const totalMomentA = dist.mIntFrom0 + cfg.pointP * cfg.pointX + cfg.momentM0;
    const rB = totalMomentA / cfg.xB;
    const rA = totalVertical - rB;
    const xBarTotal = totalVertical > 0 ? (dist.mIntFrom0 + cfg.pointP * cfg.pointX) / totalVertical : null;
    return { distW: dist.wInt, distMomentA: dist.mIntFrom0, totalVertical, rA, rB, xBarTotal };
  }

  function evaluateComplexPoint(cfg, x, side = 'right', reactions = null) {
    validateComplexParams(cfg);
    if (!Number.isFinite(x) || x < -1e-12 || x > cfg.L + 1e-12) {
      throw new Error('A posição x deve estar em [0, L].');
    }
    const xc = Math.min(Math.max(x, 0), cfg.L);
    const gl = reactions || computeGlobalReactions(cfg);
    const eps = 1e-11;
    const active = (pos) => (side === 'left' ? xc > pos + eps : xc >= pos - eps);

    const upToX = integrateDistMoment(cfg, xc, 80);
    const mDistLocal = xc * upToX.wInt - upToX.mIntFrom0;

    let V = gl.rA - upToX.wInt;
    let M = gl.rA * xc - mDistLocal;

    if (active(cfg.xB)) {
      V += gl.rB;
      M += gl.rB * (xc - cfg.xB);
    }
    if (cfg.pointP > 0 && active(cfg.pointX)) {
      V -= cfg.pointP;
      M -= cfg.pointP * (xc - cfg.pointX);
    }
    if (Math.abs(cfg.momentM0) > 0 && active(cfg.momentX)) {
      M += cfg.momentM0;
    }

    // Equivalent single vertical resultant (preserving rA, rB, and optional M0)
    let vEq = gl.rA;
    let mEq = gl.rA * xc;
    if (active(cfg.xB)) {
      vEq += gl.rB;
      mEq += gl.rB * (xc - cfg.xB);
    }
    if (gl.totalVertical > 0 && gl.xBarTotal !== null && active(gl.xBarTotal)) {
      vEq -= gl.totalVertical;
      mEq -= gl.totalVertical * (xc - gl.xBarTotal);
    }
    if (Math.abs(cfg.momentM0) > 0 && active(cfg.momentX)) {
      mEq += cfg.momentM0;
    }

    return {
      x: xc,
      w: loadIntensityAt(cfg, xc),
      V,
      M,
      vEq,
      mEq,
    };
  }

  function solveComplexBeam(cfg, nInt = 400) {
    validateComplexParams(cfg);
    const gl = computeGlobalReactions(cfg);
    const sampleCount = Math.max(80, Math.round(nInt));
    const xs = new Set([0, cfg.L, cfg.xB]);
    if (cfg.profile === 'stepped' || cfg.profile === 'partial') xs.add(cfg.splitX);
    if (cfg.pointP > 0) xs.add(cfg.pointX);
    if (Math.abs(cfg.momentM0) > 0) xs.add(cfg.momentX);
    if (gl.xBarTotal !== null) xs.add(gl.xBarTotal);
    for (let i = 0; i <= sampleCount; i++) xs.add((cfg.L * i) / sampleCount);

    const sortedX = Array.from(xs).sort((a, b) => a - b);
    let maxMomentPos = -Infinity;
    let xMaxMomentPos = 0;
    let minMomentNeg = Infinity;
    let xMinMomentNeg = 0;
    let maxShearAbs = 0;
    let equivMaxMoment = 0;
    let inflectionX = null;

    let prev = null;
    for (const x of sortedX) {
      for (const side of ['left', 'right']) {
        const pt = evaluateComplexPoint(cfg, x, side, gl);
        if (pt.M > maxMomentPos) { maxMomentPos = pt.M; xMaxMomentPos = x; }
        if (pt.M < minMomentNeg) { minMomentNeg = pt.M; xMinMomentNeg = x; }
        maxShearAbs = Math.max(maxShearAbs, Math.abs(pt.V));
        equivMaxMoment = Math.max(equivMaxMoment, Math.abs(pt.mEq));
        if (
          inflectionX === null &&
          prev &&
          prev.x > 0.02 * cfg.L &&
          x < cfg.xB - 1e-6 &&
          prev.M * pt.M < 0 &&
          Math.abs(x - cfg.momentX) > 1e-4
        ) {
          const frac = Math.abs(prev.M) / (Math.abs(prev.M) + Math.abs(pt.M));
          inflectionX = prev.x + frac * (x - prev.x);
        }
        prev = pt;
      }
    }

    const eqForceResidual = Math.abs(gl.rA + gl.rB - gl.totalVertical);
    const eqMomentResidual = Math.abs(gl.rB * cfg.xB - (gl.distMomentA + cfg.pointP * cfg.pointX + cfg.momentM0));

    return {
      cfg: { ...cfg },
      distW: gl.distW,
      totalVertical: gl.totalVertical,
      xBarTotal: gl.xBarTotal,
      rA: gl.rA,
      rB: gl.rB,
      maxMomentPos,
      xMaxMomentPos,
      minMomentNeg,
      xMinMomentNeg,
      maxShearAbs,
      equivMaxMoment,
      momentRatio: maxMomentPos > 1e-6 ? equivMaxMoment / maxMomentPos : null,
      inflectionX,
      eqForceResidual,
      eqMomentResidual,
      hasOverhang: cfg.xB < cfg.L - 1e-6,
    };
  }

  function sampleComplexBeam(cfg, steps = 160) {
    validateComplexParams(cfg);
    const gl = computeGlobalReactions(cfg);
    const eps = Math.min(1e-7, cfg.L * 1e-7);
    const critical = [cfg.xB];
    if (cfg.profile === 'stepped' || cfg.profile === 'partial') critical.push(cfg.splitX);
    if (cfg.pointP > 0) critical.push(cfg.pointX);
    if (Math.abs(cfg.momentM0) > 0) critical.push(cfg.momentX);
    if (gl.xBarTotal !== null) critical.push(gl.xBarTotal);

    const pts = [];
    for (let i = 0; i <= steps; i++) {
      pts.push({ x: (cfg.L * i) / steps, side: 'right' });
    }
    for (const c of critical) {
      if (c > eps && c < cfg.L - eps) {
        pts.push({ x: c, side: 'left' });
        pts.push({ x: c, side: 'right' });
      }
    }
    pts.sort((a, b) => (a.x !== b.x ? a.x - b.x : (a.side === 'left' ? -1 : 1)));
    return pts.map((p) => evaluateComplexPoint(cfg, p.x, p.side, gl));
  }

  const api = {
    PRESETS,
    COMPLEX_PRESETS,
    validateParams,
    validateComplexParams,
    morphUniformToTriangle,
    integrateNumeric,
    evaluateInternalForces,
    computeTrapezoidalLoad,
    sampleBeamDiagrams,
    loadIntensityAt,
    evaluateComplexPoint,
    solveComplexBeam,
    sampleComplexBeam,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.E02 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
