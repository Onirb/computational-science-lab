(function (root) {
  'use strict';

  const PRESETS = {
    obra_nova: {
      id: 'obra_nova',
      label: 'Obra nova (triagem padrão)',
      totalMass: 100,
      classA: 68,
      classB: 22,
      classC: 7,
      classD: 3,
      segregationRate: 0.7,
      reuseShareA: 0.2,
      triageLoss: 0.12,
      contaminationFactor: 0.5,
      informalLeakage: 0.15,
    },
    canteiro_exemplar: {
      id: 'canteiro_exemplar',
      label: 'Canteiro exemplar (95% seg.)',
      totalMass: 100,
      classA: 68,
      classB: 22,
      classC: 7,
      classD: 3,
      segregationRate: 0.95,
      reuseShareA: 0.3,
      triageLoss: 0.06,
      contaminationFactor: 0.3,
      informalLeakage: 0.02,
    },
    sem_triagem: {
      id: 'sem_triagem',
      label: 'Sem separação na fonte (15%)',
      totalMass: 100,
      classA: 68,
      classB: 22,
      classC: 7,
      classD: 3,
      segregationRate: 0.15,
      reuseShareA: 0.05,
      triageLoss: 0.2,
      contaminationFactor: 0.75,
      informalLeakage: 0.3,
    },
    demolicao_seletiva: {
      id: 'demolicao_seletiva',
      label: 'Demolição seletiva',
      totalMass: 100,
      classA: 78,
      classB: 14,
      classC: 5,
      classD: 3,
      segregationRate: 0.85,
      reuseShareA: 0.15,
      triageLoss: 0.1,
      contaminationFactor: 0.4,
      informalLeakage: 0.05,
    },
    demolicao_convencional: {
      id: 'demolicao_convencional',
      label: 'Demolição convencional',
      totalMass: 100,
      classA: 75,
      classB: 12,
      classC: 9,
      classD: 4,
      segregationRate: 0.2,
      reuseShareA: 0.05,
      triageLoss: 0.22,
      contaminationFactor: 0.85,
      informalLeakage: 0.25,
    },
  };

  function validateParams(params) {
    if (!params || typeof params !== 'object') {
      throw new Error('Parâmetros ausentes ou inválidos.');
    }
    const fields = [
      'totalMass',
      'classA',
      'classB',
      'classC',
      'classD',
      'segregationRate',
      'reuseShareA',
      'triageLoss',
      'contaminationFactor',
      'informalLeakage',
    ];
    for (const k of fields) {
      if (typeof params[k] !== 'number' || !Number.isFinite(params[k])) {
        throw new Error(`Parâmetro inválido (${k}): informe um número finito.`);
      }
    }
    if (params.totalMass <= 0) {
      throw new Error('A massa total gerada deve ser estritamente positiva.');
    }
    for (const k of ['classA', 'classB', 'classC', 'classD']) {
      if (params[k] < 0) {
        throw new Error(`A massa de ${k} não pode ser negativa.`);
      }
    }
    const sumClasses = params.classA + params.classB + params.classC + params.classD;
    if (Math.abs(sumClasses - params.totalMass) > 1e-6) {
      throw new Error(
        `A soma das classes A–D (${sumClasses.toFixed(2)}) deve igualar a massa total (${params.totalMass.toFixed(2)}).`
      );
    }
    for (const k of ['segregationRate', 'reuseShareA', 'triageLoss', 'contaminationFactor', 'informalLeakage']) {
      if (params[k] < 0 || params[k] > 1) {
        throw new Error(`A taxa ${k} deve estar entre 0 e 1.`);
      }
    }
    return { ...params };
  }

  function computeWasteFlow(params) {
    const p = validateParams(params);
    const s = p.segregationRate;

    // Stage 2: Source segregation vs. mixed stream
    const segA = p.classA * s;
    const segB = p.classB * s;
    const segC = p.classC * s;
    const segD = p.classD * s;
    const mixA = p.classA * (1 - s);
    const mixB = p.classB * (1 - s);
    const mixC = p.classC * (1 - s);
    const mixD = p.classD * (1 - s);

    const totalSegregated = segA + segB + segC + segD;
    const totalMixed = mixA + mixB + mixC + mixD;

    // Segregated paths
    const reuso = segA * p.reuseShareA;
    const segAAfterReuse = segA - reuso;
    const recA_seg = segAAfterReuse * (1 - p.triageLoss);
    const rejA_seg = segAAfterReuse * p.triageLoss;

    const recB_seg = segB * (1 - p.triageLoss);
    const rejB_seg = segB * p.triageLoss;

    const aterroC_seg = segC;
    const perigD_seg = segD;

    // Mixed stream: informal dumping leakage first
    const leakA = mixA * p.informalLeakage;
    const leakB = mixB * p.informalLeakage;
    const leakC = mixC * p.informalLeakage;
    const leakD = mixD * p.informalLeakage;
    const descarteIrregular = leakA + leakB + leakC + leakD;

    const remA = mixA - leakA;
    const remB = mixB - leakB;
    const remC = mixC - leakC;
    const remD = mixD - leakD;

    // Cross-contamination penalty induced by gypsum (C) + hazardous (D) in mixed stream
    const cdShare = totalMixed > 0 ? (mixC + mixD) / totalMixed : 0;
    const contamPenalty = p.contaminationFactor > 0 && cdShare > 0
      ? Math.min(1, p.contaminationFactor * cdShare * 5)
      : 0;

    const recA_mix = remA * (1 - contamPenalty) * (1 - p.triageLoss);
    const rejA_mix = remA * (1 - contamPenalty) * p.triageLoss;
    const aterroA_contam = remA * contamPenalty;

    const contamB = 0.5 * contamPenalty;
    const recB_mix = remB * (1 - contamB) * (1 - p.triageLoss);
    const rejB_mix = remB * (1 - contamB) * p.triageLoss;
    const aterroB_contam = remB * contamB;

    const reciclagem = recA_seg + recB_seg + recA_mix + recB_mix;
    const rejeitoTriagem = rejA_seg + rejB_seg + rejA_mix + rejB_mix;
    const aterroControlado = aterroC_seg + aterroA_contam + aterroB_contam + remC;
    const destinacaoPerigosa = perigD_seg + remD;

    const sinks = {
      reuso,
      reciclagem,
      rejeitoTriagem,
      aterroControlado,
      destinacaoPerigosa,
      descarteIrregular,
    };

    const sumSinks =
      reuso +
      reciclagem +
      rejeitoTriagem +
      aterroControlado +
      destinacaoPerigosa +
      descarteIrregular;
    const massError = Math.abs(sumSinks - p.totalMass);

    return {
      params: p,
      stageTotals: {
        generated: p.totalMass,
        segregated: totalSegregated,
        mixed: totalMixed,
        formalMixed: remA + remB + remC + remD,
        finalSum: sumSinks,
      },
      contamPenalty,
      cdShare,
      contaminatedClassAMass: aterroA_contam,
      sinks,
      sumSinks,
      massError,
      circularMass: reuso + reciclagem,
      circularRate: (reuso + reciclagem) / p.totalMass,
      landfillAndRejectRate: (rejeitoTriagem + aterroControlado) / p.totalMass,
      irregularRate: descarteIrregular / p.totalMass,
    };
  }

  function sweepSegregation(params, steps = 20) {
    const p = validateParams(params);
    const out = [];
    for (let i = 0; i <= steps; i++) {
      const rate = i / steps;
      const res = computeWasteFlow({ ...p, segregationRate: rate });
      out.push({
        segregationRate: rate,
        circularRate: res.circularRate,
        landfillAndRejectRate: res.landfillAndRejectRate,
        irregularRate: res.irregularRate,
        hazardousRate: res.sinks.destinacaoPerigosa / p.totalMass,
      });
    }
    return out;
  }

  const api = {
    PRESETS,
    validateParams,
    computeWasteFlow,
    sweepSegregation,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.E08 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
