(function (root) {
  'use strict';

  const TCU_EDIFICIOS = {
    q1: 0.2034,
    med: 0.2212,
    q3: 0.25,
  };

  const DEFAULT_BDI = {
    ac: 0.04,
    sg: 0.008,
    r: 0.0127,
    df: 0.0123,
    l: 0.074,
    i: 0.0665,
  };

  const DEFAULT_ITEMS = [
    { id: 'TERR', name: 'Terraplenagem e fundações', unit: 'm³', q0: 320, p0: 280 },
    { id: 'ESTR', name: 'Estrutura de concreto e aço', unit: 'm³', q0: 185, p0: 1550 },
    { id: 'ALV', name: 'Alvenaria e vedações', unit: 'm²', q0: 1200, p0: 95 },
    { id: 'INST', name: 'Instalações elétricas/hidráulicas', unit: 'm²', q0: 420, p0: 310 },
    { id: 'REV', name: 'Revestimentos e pintura', unit: 'm²', q0: 1450, p0: 84 },
    { id: 'COB', name: 'Cobertura e impermeabilização', unit: 'm²', q0: 380, p0: 200 },
  ];

  const PRESETS = {
    baseline: {
      id: 'baseline',
      label: 'Orçamento base (sem desvio)',
      dqPct: { TERR: 0, ESTR: 0, ALV: 0, INST: 0, REV: 0, COB: 0 },
      dpPct: { TERR: 0, ESTR: 0, ALV: 0, INST: 0, REV: 0, COB: 0 },
      bdiActual: { ...DEFAULT_BDI },
    },
    inflacao_estrutura: {
      id: 'inflacao_estrutura',
      label: 'Choque de preço (Estrutura/Inst.)',
      dqPct: { TERR: 0, ESTR: 0, ALV: 0, INST: 0, REV: 0, COB: 0 },
      dpPct: { TERR: 0, ESTR: 18, ALV: 4, INST: 12, REV: 0, COB: 5 },
      bdiActual: { ...DEFAULT_BDI },
    },
    aditivo_quantidades: {
      id: 'aditivo_quantidades',
      label: 'Aditivo de quantidades',
      dqPct: { TERR: 25, ESTR: 8, ALV: 5, INST: 0, REV: 15, COB: 0 },
      dpPct: { TERR: 0, ESTR: 0, ALV: 0, INST: 0, REV: 0, COB: 0 },
      bdiActual: { ...DEFAULT_BDI },
    },
    bdi_acima_tcu: {
      id: 'bdi_acima_tcu',
      label: 'BDI acima do 3º quartil TCU',
      dqPct: { TERR: 0, ESTR: 0, ALV: 0, INST: 0, REV: 0, COB: 0 },
      dpPct: { TERR: 0, ESTR: 0, ALV: 0, INST: 0, REV: 0, COB: 0 },
      bdiActual: { ac: 0.055, sg: 0.008, r: 0.0127, df: 0.0123, l: 0.095, i: 0.0865 },
    },
    misto: {
      id: 'misto',
      label: 'Cenário misto (Q + P + BDI)',
      dqPct: { TERR: 18, ESTR: 6, ALV: 4, INST: 5, REV: 10, COB: 0 },
      dpPct: { TERR: 4, ESTR: 14, ALV: 3, INST: 10, REV: 5, COB: 8 },
      bdiActual: { ac: 0.045, sg: 0.008, r: 0.0127, df: 0.0123, l: 0.085, i: 0.0865 },
    },
  };

  function validateBDI(bdi) {
    if (!bdi || typeof bdi !== 'object') {
      throw new Error('Parâmetros de BDI ausentes ou inválidos.');
    }
    const keys = ['ac', 'sg', 'r', 'df', 'l', 'i'];
    for (const k of keys) {
      if (typeof bdi[k] !== 'number' || !Number.isFinite(bdi[k])) {
        throw new Error(`Parcela de BDI inválida (${k}): informe um número finito.`);
      }
      if (bdi[k] < 0) {
        throw new Error(`A parcela de BDI (${k}) não pode ser negativa.`);
      }
    }
    if (bdi.i >= 0.95) {
      throw new Error('A alíquota de tributos (i) deve ser inferior a 95%.');
    }
    return { ac: bdi.ac, sg: bdi.sg, r: bdi.r, df: bdi.df, l: bdi.l, i: bdi.i };
  }

  function computeBDI(bdi) {
    const b = validateBDI(bdi);
    const rate = (((1 + b.ac + b.sg + b.r) * (1 + b.df) * (1 + b.l)) / (1 - b.i)) - 1;
    const additiveRate = b.ac + b.sg + b.r + b.df + b.l + b.i;
    const compoundingGap = rate - additiveRate;

    let status;
    let statusLabel;
    if (rate < TCU_EDIFICIOS.q1) {
      status = 'abaixo_q1';
      statusLabel = 'Abaixo do 1º quartil';
    } else if (rate <= TCU_EDIFICIOS.q3) {
      status = 'faixa_referencia';
      statusLabel = 'Dentro da faixa TCU';
    } else {
      status = 'acima_q3';
      statusLabel = 'Acima do 3º quartil';
    }

    return { ...b, rate, additiveRate, compoundingGap, status, statusLabel };
  }

  function validateItems(items) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Informe ao menos um serviço no orçamento.');
    }
    return items.map((it) => {
      if (!it || typeof it.id !== 'string' || !it.id.trim()) {
        throw new Error('Cada serviço deve possuir um identificador válido.');
      }
      for (const field of ['q0', 'p0', 'q1', 'p1']) {
        if (typeof it[field] !== 'number' || !Number.isFinite(it[field]) || it[field] < 0) {
          throw new Error(`Valor inválido (${field}) no item ${it.id}.`);
        }
      }
      return {
        id: it.id,
        name: it.name || it.id,
        unit: it.unit || 'un',
        q0: it.q0,
        p0: it.p0,
        q1: it.q1,
        p1: it.p1,
      };
    });
  }

  function analyzeBudgetVariance({ items, bdiBase = DEFAULT_BDI, bdiActual = DEFAULT_BDI }) {
    const cleanItems = validateItems(items);
    const b0 = computeBDI(bdiBase);
    const b1 = computeBDI(bdiActual);

    let cd0 = 0;
    let cd1 = 0;
    let sumEffectQ_cd = 0;
    let sumEffectP_cd = 0;
    let sumEffectQP_cd = 0;

    const evaluated = cleanItems.map((it) => {
      const iCd0 = it.q0 * it.p0;
      const iCd1 = it.q1 * it.p1;
      const dq = it.q1 - it.q0;
      const dp = it.p1 - it.p0;
      const effectQ_cd = dq * it.p0;
      const effectP_cd = it.q0 * dp;
      const effectQP_cd = dq * dp;
      const deltaCD = iCd1 - iCd0;

      cd0 += iCd0;
      cd1 += iCd1;
      sumEffectQ_cd += effectQ_cd;
      sumEffectP_cd += effectP_cd;
      sumEffectQP_cd += effectQP_cd;

      return {
        ...it,
        cd0: iCd0,
        cd1: iCd1,
        effectQ_cd,
        effectP_cd,
        effectQP_cd,
        deltaCD,
      };
    });

    const deltaCD = cd1 - cd0;
    const pv0 = cd0 * (1 + b0.rate);
    const pv1 = cd1 * (1 + b1.rate);
    const deltaPV = pv1 - pv0;

    const effectQ_pv = sumEffectQ_cd * (1 + b0.rate);
    const effectP_pv = sumEffectP_cd * (1 + b0.rate);
    const effectQP_pv = sumEffectQP_cd * (1 + b0.rate);
    const dBdi = b1.rate - b0.rate;
    const effectBDI_pv = cd0 * dBdi;
    const effectCDBDI_pv = deltaCD * dBdi;

    const reconciledDeltaPV = effectQ_pv + effectP_pv + effectQP_pv + effectBDI_pv + effectCDBDI_pv;
    const closureError = Math.abs(reconciledDeltaPV - deltaPV);

    const factors = [
      { key: 'Q', label: 'Quantidade (ΔQ)', value: effectQ_pv },
      { key: 'P', label: 'Preço unitário (ΔP)', value: effectP_pv },
      { key: 'QP', label: 'Interação (ΔQ×ΔP)', value: effectQP_pv },
      { key: 'BDI', label: 'Taxa de BDI (ΔBDI)', value: effectBDI_pv },
      { key: 'CDBDI', label: 'Interação (ΔCD×ΔBDI)', value: effectCDBDI_pv },
    ];
    const dominantFactor = factors.reduce((best, cur) =>
      Math.abs(cur.value) > Math.abs(best.value) ? cur : best
    );

    const totalAbsDeltaCD = evaluated.reduce((s, it) => s + Math.abs(it.deltaCD), 0);
    let cumAbs = 0;
    const pareto = [...evaluated]
      .sort((a, b) => Math.abs(b.deltaCD) - Math.abs(a.deltaCD))
      .map((it) => {
        cumAbs += Math.abs(it.deltaCD);
        return {
          ...it,
          absShare: totalAbsDeltaCD > 0 ? Math.abs(it.deltaCD) / totalAbsDeltaCD : 0,
          cumAbsShare: totalAbsDeltaCD > 0 ? cumAbs / totalAbsDeltaCD : 0,
        };
      });

    return {
      bdiBase: b0,
      bdiActual: b1,
      cd0,
      cd1,
      deltaCD,
      pv0,
      pv1,
      deltaPV,
      deltaPVPct: pv0 > 0 ? (deltaPV / pv0) * 100 : 0,
      effectQ_cd: sumEffectQ_cd,
      effectP_cd: sumEffectP_cd,
      effectQP_cd: sumEffectQP_cd,
      effectQ_pv,
      effectP_pv,
      effectQP_pv,
      effectBDI_pv,
      effectCDBDI_pv,
      closureError,
      dominantFactor,
      items: evaluated,
      pareto,
    };
  }

  const api = {
    TCU_EDIFICIOS,
    DEFAULT_BDI,
    DEFAULT_ITEMS,
    PRESETS,
    validateBDI,
    computeBDI,
    validateItems,
    analyzeBudgetVariance,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.E06 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
