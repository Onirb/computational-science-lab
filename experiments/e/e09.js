(function (root) {
  'use strict';

  const KG_TO_KN = 0.00980665;
  const KGF_PER_KN = 1 / KG_TO_KN;

  const PROFILES = {
    steel_single: {
      id: 'steel_single',
      material: 'steel',
      label: 'Aço · Cantoneira simples L 50,8×9,5',
      Ag: 8.76,
      rMin: 0.99,
      rMax: 1.894,
      bf: 50.8,
      tf: 9.5,
      fy: 25,
      E2008: 20000,
      E1988: 20500,
      Q: 1,
      defaultL: 128,
      defaultNdKn: 35.67,
      barRef: 'B10-16',
    },
    steel_double: {
      id: 'steel_double',
      material: 'steel',
      label: 'Aço · Cantoneira dupla 2×L 50,8×9,5',
      Ag: 17.52,
      rMin: 1.51,
      rMax: 2.59,
      bf: 50.8,
      tf: 9.5,
      fy: 25,
      E2008: 20000,
      E1988: 20500,
      Q: 1,
      defaultL: 100,
      defaultNdKn: 27.09,
      barRef: 'B8-10',
    },
    wood_single: {
      id: 'wood_single',
      material: 'wood',
      label: 'Madeira · Champagne simples 4×15 cm',
      b: 4,
      h: 15,
      Ag: 60,
      Imin: 80,
      Wmin: 40,
      rMin: Math.sqrt(80 / 60),
      fc0d: 279.6,
      Ec0ef: 96608.4,
      phi: 0.8,
      psi1: 0.2,
      psi2: 0.2,
      defaultL: 104,
      defaultFdKgf: 1232.87,
      defaultNgkKgf: 536.6,
      defaultNqkKgf: 582.3,
      barRef: 'B9-11',
    },
    wood_double: {
      id: 'wood_double',
      material: 'wood',
      label: 'Madeira · Champagne dupla 2×(4×15 cm)',
      b: 8,
      h: 15,
      Ag: 120,
      Imin: 2000,
      Wmin: 333.3333,
      rMin: Math.sqrt(2000 / 120),
      fc0d: 279.6,
      Ec0ef: 96608.4,
      phi: 0.8,
      psi1: 0.2,
      psi2: 0.2,
      defaultL: 100,
      defaultFdKgf: 3049.1,
      defaultNgkKgf: 1327.0,
      defaultNqkKgf: 1440.0,
      barRef: 'B8-10',
    },
  };

  const PRESETS = {
    b10_16_steel: {
      profileId: 'steel_single',
      L: 128,
      K: 1,
      NdKn: 35.67,
      label: 'B10-16 · Aço simples (128 cm)',
    },
    b8_10_steel: {
      profileId: 'steel_double',
      L: 100,
      K: 1,
      NdKn: 27.09,
      label: 'B8-10 · Aço dupla (100 cm)',
    },
    b9_11_wood: {
      profileId: 'wood_single',
      L: 104,
      K: 1,
      NdKn: 1232.87 * KG_TO_KN,
      label: 'B9-11 · Madeira simples (104 cm)',
    },
    b17_20_wood: {
      profileId: 'wood_single',
      L: 128,
      K: 1,
      NdKn: 1066.88 * KG_TO_KN,
      label: 'B17-20 · Madeira simples (128 cm)',
    },
  };

  function validateInput({ profileId, L, K, NdKn }) {
    if (!profileId || !Object.prototype.hasOwnProperty.call(PROFILES, profileId)) {
      throw new Error(`Perfil desconhecido: ${profileId}`);
    }
    if (!Number.isFinite(L) || !Number.isFinite(K) || !Number.isFinite(NdKn)) {
      throw new Error('Comprimento L, coeficiente K e esforço NdKn devem ser números finitos.');
    }
    if (L <= 0 || K <= 0) {
      throw new Error('Comprimento L e coeficiente de flambagem K devem ser positivos.');
    }
    if (NdKn < 0) {
      throw new Error('A força axial de compressão solicitante NdKn não pode ser negativa.');
    }
  }

  function steelChi2008(lambda0) {
    if (!Number.isFinite(lambda0) || lambda0 <= 0) {
      throw new Error('Índice de esbeltez reduzido lambda0 deve ser finito e positivo.');
    }
    if (lambda0 <= 1.5) {
      return Math.pow(0.658, lambda0 * lambda0);
    }
    return 0.877 / (lambda0 * lambda0);
  }

  function steelRho1988CurveC(lambda0) {
    if (!Number.isFinite(lambda0) || lambda0 <= 0) {
      throw new Error('Índice de esbeltez reduzido lambda0 deve ser finito e positivo.');
    }
    if (lambda0 <= 0.2) {
      return 1;
    }
    const B = (1 + 0.384 * (lambda0 - 0.2) + lambda0 * lambda0) / (2 * lambda0 * lambda0);
    return B - Math.sqrt(Math.max(0, B * B - 1 / (lambda0 * lambda0)));
  }

  function computeSteelBuckling({ profileId = 'steel_single', L, K = 1, NdKn = 35.67 }) {
    validateInput({ profileId, L, K, NdKn });
    const p = PROFILES[profileId];
    if (p.material !== 'steel') {
      throw new Error(`Perfil ${profileId} não é de aço.`);
    }

    const Le = K * L;
    const lambda = Le / p.rMin;
    const slendernessOk = lambda <= 200;

    const sigmaEuler = (Math.PI * Math.PI * p.E2008) / (lambda * lambda);
    const NeKn = sigmaEuler * p.Ag;
    const NplKn = p.Ag * p.fy;

    const lambda0_2008 = (lambda / Math.PI) * Math.sqrt((p.Q * p.fy) / p.E2008);
    const chi2008 = steelChi2008(lambda0_2008);
    const NRd2008Kn = (chi2008 * p.Q * p.Ag * p.fy) / 1.1;

    const lambda0_1988 = (lambda / Math.PI) * Math.sqrt((p.Q * p.fy) / p.E1988);
    const rho1988 = steelRho1988CurveC(lambda0_1988);
    const NRd1988Kn = 0.9 * rho1988 * p.Q * p.Ag * p.fy;

    const utilization = NdKn / NRd2008Kn;
    const utilization1988 = NdKn / NRd1988Kn;

    let governingMode;
    if (!slendernessOk) {
      governingMode = 'esbeltez_excedida';
    } else if (lambda0_2008 <= 0.2) {
      governingMode = 'escoamento';
    } else if (lambda0_2008 <= 1.5) {
      governingMode = 'flambagem_inelastica';
    } else {
      governingMode = 'flambagem_elastica';
    }

    return {
      profileId,
      material: 'steel',
      L,
      K,
      Le,
      NdKn,
      rMin: p.rMin,
      Ag: p.Ag,
      lambda,
      slendernessLimit: 200,
      slendernessOk,
      sigmaEuler,
      NeKn,
      NplKn,
      lambda0_2008,
      chi2008,
      NRd2008Kn,
      NRdKn: NRd2008Kn,
      lambda0_1988,
      rho1988,
      NRd1988Kn,
      utilization,
      utilization1988,
      governingMode,
      passes: slendernessOk && utilization <= 1,
    };
  }

  function evaluateWoodUtilization(profile, L, K, FdKgf, NgkKgf, NqkKgf, km = 1.0) {
    const Le = K * L;
    const lambda = Le / profile.rMin;
    const FeKgf = (Math.PI * Math.PI * profile.Ec0ef * profile.Imin) / (Le * Le);

    let regime;
    if (lambda <= 40) {
      regime = 'curta';
    } else if (lambda <= 80) {
      regime = 'medianamente_esbelta';
    } else if (lambda <= 140) {
      regime = 'esbelta';
    } else {
      regime = 'super_esbelta';
    }

    const ea = Le / 300;
    const ei = profile.b / 30;
    const Ngef = NgkKgf + (profile.psi1 + profile.psi2) * NqkKgf;

    if (lambda <= 40) {
      const sigmaC = FdKgf / profile.Ag;
      return {
        Le,
        lambda,
        FeKgf,
        regime,
        ea,
        ei,
        ec: 0,
        eTotal: 0,
        MdKgfCm: 0,
        sigmaC,
        sigmaM: 0,
        collapsed: false,
        util: sigmaC / profile.fc0d,
      };
    }

    let ec = 0;
    if (lambda > 80) {
      if (Ngef >= FeKgf) {
        return {
          Le,
          lambda,
          FeKgf,
          regime,
          ea,
          ei,
          ec: Infinity,
          eTotal: Infinity,
          MdKgfCm: Infinity,
          sigmaC: FdKgf / profile.Ag,
          sigmaM: Infinity,
          collapsed: true,
          util: Infinity,
        };
      }
      ec = (ea + ei) * (Math.exp((profile.phi * Ngef) / (FeKgf - Ngef)) - 1);
    }

    if (FdKgf >= FeKgf) {
      return {
        Le,
        lambda,
        FeKgf,
        regime,
        ea,
        ei,
        ec,
        eTotal: ea + ei + ec,
        MdKgfCm: Infinity,
        sigmaC: FdKgf / profile.Ag,
        sigmaM: Infinity,
        collapsed: true,
        util: Infinity,
      };
    }

    const eTotal = ea + ei + ec;
    const MdKgfCm = FdKgf * eTotal * (FeKgf / (FeKgf - FdKgf));
    const sigmaC = FdKgf / profile.Ag;
    const sigmaM = MdKgfCm / profile.Wmin;
    const util = Math.pow(sigmaC / profile.fc0d, 2) + (km * sigmaM) / profile.fc0d;

    return {
      Le,
      lambda,
      FeKgf,
      regime,
      ea,
      ei,
      ec,
      eTotal,
      MdKgfCm,
      sigmaC,
      sigmaM,
      collapsed: false,
      util,
    };
  }

  function computeWoodBuckling({
    profileId = 'wood_single',
    L,
    K = 1,
    NdKn = 1232.87 * KG_TO_KN,
    NgkRatio = 0.435,
    NqkRatio = 0.472,
    km = 1.0,
  }) {
    validateInput({ profileId, L, K, NdKn });
    const p = PROFILES[profileId];
    if (p.material !== 'wood') {
      throw new Error(`Perfil ${profileId} não é de madeira.`);
    }

    const FdKgf = NdKn * KGF_PER_KN;
    const evalCurrent = evaluateWoodUtilization(
      p,
      L,
      K,
      FdKgf,
      FdKgf * NgkRatio,
      FdKgf * NqkRatio,
      km
    );

    const NplKgf = p.fc0d * p.Ag;
    let lo = 0;
    let hi = 0.9999 * Math.min(evalCurrent.FeKgf, NplKgf);
    for (let iter = 0; iter < 60; iter++) {
      const mid = 0.5 * (lo + hi);
      const check = evaluateWoodUtilization(
        p,
        L,
        K,
        mid,
        mid * NgkRatio,
        mid * NqkRatio,
        km
      );
      if (!check.collapsed && check.util <= 1) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const maxFdKgf = lo;
    const NRdKn = maxFdKgf * KG_TO_KN;
    const NeKn = evalCurrent.FeKgf * KG_TO_KN;
    const NplKn = NplKgf * KG_TO_KN;
    const chiEff = maxFdKgf / NplKgf;
    const slendernessOk = evalCurrent.lambda <= 140;
    const utilization = NRdKn > 0 ? NdKn / NRdKn : Infinity;

    return {
      profileId,
      material: 'wood',
      L,
      K,
      Le: evalCurrent.Le,
      NdKn,
      FdKgf,
      rMin: p.rMin,
      Ag: p.Ag,
      lambda: evalCurrent.lambda,
      slendernessLimit: 140,
      slendernessOk,
      regime: evalCurrent.regime,
      FeKgf: evalCurrent.FeKgf,
      NeKn,
      NplKgf,
      NplKn,
      maxFdKgf,
      NRdKn,
      chiEff,
      ea: evalCurrent.ea,
      ei: evalCurrent.ei,
      ec: evalCurrent.ec,
      eTotal: evalCurrent.eTotal,
      MdKgfCm: evalCurrent.MdKgfCm,
      sigmaC: evalCurrent.sigmaC,
      sigmaM: evalCurrent.sigmaM,
      evalUtil: evalCurrent.util,
      utilization,
      passes: slendernessOk && !evalCurrent.collapsed && evalCurrent.util <= 1,
    };
  }

  function computeBar({ profileId, L, K = 1, NdKn }) {
    validateInput({ profileId, L, K, NdKn });
    const p = PROFILES[profileId];
    return p.material === 'steel'
      ? computeSteelBuckling({ profileId, L, K, NdKn })
      : computeWoodBuckling({ profileId, L, K, NdKn });
  }

  function auditWood2017Bug() {
    const p = PROFILES.wood_single;
    const res = evaluateWoodUtilization(
      p,
      104,
      1,
      1232.87,
      536.6,
      582.3,
      1.0
    );
    const sigmaCHistoricalBug = res.MdKgfCm / p.Ag;
    const utilHistoricalBug =
      Math.pow(sigmaCHistoricalBug / p.fc0d, 2) + (0.5 * res.sigmaM) / p.fc0d;
    const sigmaCCorrect = 1232.87 / p.Ag;
    const utilCorrect =
      Math.pow(sigmaCCorrect / p.fc0d, 2) + (1.0 * res.sigmaM) / p.fc0d;

    return {
      barRef: 'B9-11',
      L: 104,
      FdKgf: 1232.87,
      FeKgf: res.FeKgf,
      ea: res.ea,
      ei: res.ei,
      ec: res.ec,
      eTotal: res.eTotal,
      MdKgfCm: res.MdKgfCm,
      sigmaM: res.sigmaM,
      sigmaCHistoricalBug,
      utilHistoricalBug,
      sigmaCCorrect,
      utilCorrect,
    };
  }

  function sampleComparisonCurves(lambdaMax = 220, steps = 110) {
    if (!Number.isFinite(lambdaMax) || lambdaMax <= 5 || !Number.isInteger(steps) || steps < 2) {
      throw new Error('Parâmetros da amostragem de curvas inválidos.');
    }
    const pts = [];
    const s = PROFILES.steel_single;
    const w = PROFILES.wood_single;
    for (let i = 0; i <= steps; i++) {
      const lambda = 5 + ((lambdaMax - 5) * i) / steps;
      const eulerSteel = Math.min(1.5, (Math.PI * Math.PI * s.E2008) / (lambda * lambda * s.fy));
      const steel2008 = steelChi2008((lambda / Math.PI) * Math.sqrt(s.fy / s.E2008));
      const steel1988 = steelRho1988CurveC((lambda / Math.PI) * Math.sqrt(s.fy / s.E1988));
      const woodRes = computeWoodBuckling({
        profileId: 'wood_single',
        L: lambda * w.rMin,
        K: 1,
        NdKn: 10,
      });
      pts.push({
        lambda,
        eulerSteel,
        steel2008,
        steel1988,
        woodChampagne: woodRes.chiEff,
      });
    }
    return pts;
  }

  const api = {
    KG_TO_KN,
    KGF_PER_KN,
    PROFILES,
    PRESETS,
    validateInput,
    steelChi2008,
    steelRho1988CurveC,
    computeSteelBuckling,
    evaluateWoodUtilization,
    computeWoodBuckling,
    computeBar,
    auditWood2017Bug,
    sampleComparisonCurves,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.E09 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
