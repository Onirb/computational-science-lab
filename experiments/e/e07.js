(function (root) {
  'use strict';

  const DEFAULT_TASKS = [
    { id: 'T1', name: 'Preliminares e canteiro', duration: 2, cost: 40, preds: [] },
    { id: 'T2', name: 'Fundações', duration: 3, cost: 120, preds: ['T1'] },
    { id: 'T3', name: 'Estrutura', duration: 4, cost: 240, preds: ['T2'] },
    { id: 'T4', name: 'Alvenaria (com folga)', duration: 2, cost: 110, preds: ['T3'] },
    { id: 'T5', name: 'Instalações', duration: 3, cost: 130, preds: ['T3'] },
    { id: 'T6', name: 'Acabamentos e entrega', duration: 3, cost: 160, preds: ['T4', 'T5'] },
  ];

  const PRESETS = {
    baseline: {
      id: 'baseline',
      label: 'Linha de base (sem atraso)',
      delayedTaskId: 'T3',
      shiftWeeks: 0,
      productivityFactor: 1.0,
      overheadPerWeek: 0,
      directCostPenalty: 0,
      statusWeek: 10,
    },
    pure_delay: {
      id: 'pure_delay',
      label: 'Atraso puro (+3 sem., custo fixo)',
      delayedTaskId: 'T3',
      shiftWeeks: 3,
      productivityFactor: 1.0,
      overheadPerWeek: 0,
      directCostPenalty: 0,
      statusWeek: 10,
    },
    delay_overhead: {
      id: 'delay_overhead',
      label: 'Atraso + indireto (15k/sem.)',
      delayedTaskId: 'T3',
      shiftWeeks: 3,
      productivityFactor: 1.0,
      overheadPerWeek: 15,
      directCostPenalty: 0,
      statusWeek: 12,
    },
    productivity_drop: {
      id: 'productivity_drop',
      label: 'Queda de produtividade (0,65×)',
      delayedTaskId: 'T3',
      shiftWeeks: 0,
      productivityFactor: 0.65,
      overheadPerWeek: 12,
      directCostPenalty: 0.15,
      statusWeek: 12,
    },
    terminal_spi: {
      id: 'terminal_spi',
      label: 'Viés terminal do SPI (AT = 18)',
      delayedTaskId: 'T3',
      shiftWeeks: 3,
      productivityFactor: 1.0,
      overheadPerWeek: 10,
      directCostPenalty: 0,
      statusWeek: 18,
    },
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function scheduleTasks(tasks) {
    if (!Array.isArray(tasks) || tasks.length === 0) {
      throw new Error('Informe ao menos uma etapa no cronograma.');
    }
    const map = new Map();
    for (const t of tasks) {
      if (!t || typeof t.id !== 'string' || !t.id.trim()) {
        throw new Error('Identificador de etapa inválido.');
      }
      if (map.has(t.id)) {
        throw new Error(`Etapa duplicada no cronograma: ${t.id}.`);
      }
      if (typeof t.duration !== 'number' || !Number.isFinite(t.duration) || t.duration <= 0) {
        throw new Error(`Duração inválida na etapa ${t.id}.`);
      }
      if (typeof t.cost !== 'number' || !Number.isFinite(t.cost) || t.cost < 0) {
        throw new Error(`Custo inválido na etapa ${t.id}.`);
      }
      const shift = t.shift === undefined ? 0 : t.shift;
      if (typeof shift !== 'number' || !Number.isFinite(shift) || shift < 0) {
        throw new Error(`Atraso inválido na etapa ${t.id}.`);
      }
      map.set(t.id, { ...t, preds: Array.isArray(t.preds) ? [...t.preds] : [], shift });
    }

    for (const t of map.values()) {
      for (const pid of t.preds) {
        if (!map.has(pid)) {
          throw new Error(`Predecessora inexistente (${pid}) na etapa ${t.id}.`);
        }
      }
    }

    const indeg = new Map();
    const adj = new Map();
    for (const t of map.values()) {
      indeg.set(t.id, t.preds.length);
      adj.set(t.id, []);
    }
    for (const t of map.values()) {
      for (const pid of t.preds) {
        adj.get(pid).push(t.id);
      }
    }

    const queue = [];
    for (const [id, d] of indeg.entries()) {
      if (d === 0) queue.push(id);
    }

    const order = [];
    while (queue.length > 0) {
      const id = queue.shift();
      order.push(id);
      for (const nextId of adj.get(id)) {
        indeg.set(nextId, indeg.get(nextId) - 1);
        if (indeg.get(nextId) === 0) queue.push(nextId);
      }
    }

    if (order.length !== map.size) {
      throw new Error('Ciclo de dependências detectado no cronograma.');
    }

    const scheduled = new Map();
    let totalDuration = 0;
    let totalCost = 0;

    for (const id of order) {
      const t = map.get(id);
      const predFinish = t.preds.reduce((mx, pid) => Math.max(mx, scheduled.get(pid).ef), 0);
      const es = predFinish + t.shift;
      const ef = es + t.duration;
      scheduled.set(id, { ...t, es, ef });
      if (ef > totalDuration) totalDuration = ef;
      totalCost += t.cost;
    }

    return {
      tasks: tasks.map((t) => scheduled.get(t.id)),
      totalDuration,
      totalCost,
    };
  }

  function evalCumAt(scheduledTasks, t, costKey = 'cost') {
    let total = 0;
    for (const task of scheduledTasks) {
      const frac = clamp((t - task.es) / task.duration, 0, 1);
      total += task[costKey] * frac;
    }
    return total;
  }

  function computeEarnedSchedule(ev, baseTasks, baseDuration) {
    const bac = baseTasks.reduce((s, t) => s + t.cost, 0);
    if (ev <= 0) return 0;
    if (ev >= bac) return baseDuration;

    // Sample baseline PV curve on fine step to invert monotonically
    const step = 0.05;
    let prevT = 0;
    let prevPV = 0;
    for (let t = step; t <= baseDuration + 1e-9; t += step) {
      const tc = Math.min(t, baseDuration);
      const pv = evalCumAt(baseTasks, tc, 'cost');
      if (pv >= ev) {
        const span = pv - prevPV;
        return span > 0 ? prevT + ((ev - prevPV) / span) * (tc - prevT) : tc;
      }
      prevT = tc;
      prevPV = pv;
    }
    return baseDuration;
  }

  function simulateScheduleScenario(params = {}) {
    const tasks = params.tasks || DEFAULT_TASKS;
    const delayedTaskId = params.delayedTaskId || 'T3';
    const shiftWeeks = params.shiftWeeks === undefined ? 0 : params.shiftWeeks;
    const productivityFactor = params.productivityFactor === undefined ? 1 : params.productivityFactor;
    const overheadPerWeek = params.overheadPerWeek === undefined ? 0 : params.overheadPerWeek;
    const directCostPenalty = params.directCostPenalty === undefined ? 0 : params.directCostPenalty;
    const statusWeek = params.statusWeek === undefined ? 10 : params.statusWeek;

    if (!Number.isFinite(shiftWeeks) || shiftWeeks < 0) {
      throw new Error('O atraso de início deve ser finito e não negativo.');
    }
    if (!Number.isFinite(productivityFactor) || productivityFactor <= 0) {
      throw new Error('O fator de produtividade deve ser estritamente positivo.');
    }
    if (!Number.isFinite(overheadPerWeek) || overheadPerWeek < 0) {
      throw new Error('O custo indireto semanal deve ser não negativo.');
    }
    if (!Number.isFinite(directCostPenalty) || directCostPenalty < 0) {
      throw new Error('A penalidade de custo direto deve ser não negativa.');
    }
    if (!Number.isFinite(statusWeek) || statusWeek <= 0) {
      throw new Error('A semana de medição (AT) deve ser estritamente positiva.');
    }

    const base = scheduleTasks(tasks);
    if (!base.tasks.some((t) => t.id === delayedTaskId)) {
      throw new Error(`Etapa alvo não encontrada: ${delayedTaskId}.`);
    }

    const actualInput = tasks.map((t) => {
      if (t.id !== delayedTaskId) return { ...t, shift: 0, baseCost: t.cost };
      const newDur = t.duration / productivityFactor;
      const newCost = t.cost * (1 + (productivityFactor < 1 ? directCostPenalty : 0));
      return { ...t, duration: newDur, cost: newCost, shift: shiftWeeks, baseCost: t.cost };
    });

    const actual = scheduleTasks(actualInput);
    const extraWeeks = Math.max(0, actual.totalDuration - base.totalDuration);
    const overheadCost = extraWeeks * overheadPerWeek;
    const totalAC = actual.totalCost + overheadCost;
    const maxWeek = Math.ceil(Math.max(base.totalDuration, actual.totalDuration, statusWeek));

    const overheadAt = (t) =>
      extraWeeks > 0 ? overheadCost * clamp((t - base.totalDuration) / extraWeeks, 0, 1) : 0;

    const curve = [];
    for (let t = 0; t <= maxWeek; t++) {
      const pv = evalCumAt(base.tasks, t, 'cost');
      const ev = evalCumAt(actual.tasks, t, 'baseCost');
      const ac = evalCumAt(actual.tasks, t, 'cost') + overheadAt(t);
      const prevPv = t > 0 ? evalCumAt(base.tasks, t - 1, 'cost') : 0;
      const prevAc = t > 0 ? evalCumAt(actual.tasks, t - 1, 'cost') + overheadAt(t - 1) : 0;
      curve.push({ t, pv, ev, ac, pvWeekly: pv - prevPv, acWeekly: ac - prevAc });
    }

    const pvAt = evalCumAt(base.tasks, statusWeek, 'cost');
    const evAt = evalCumAt(actual.tasks, statusWeek, 'baseCost');
    const acAt = evalCumAt(actual.tasks, statusWeek, 'cost') + overheadAt(statusWeek);
    const esAt = computeEarnedSchedule(evAt, base.tasks, base.totalDuration);

    const metrics = {
      statusWeek,
      pv: pvAt,
      ev: evAt,
      ac: acAt,
      cv: evAt - acAt,
      sv: evAt - pvAt,
      cpi: acAt > 0 ? evAt / acAt : 1,
      spi: pvAt > 0 ? evAt / pvAt : 1,
      es: esAt,
      svTime: esAt - statusWeek,
      spiTime: statusWeek > 0 ? esAt / statusWeek : 1,
    };

    const taskComparison = base.tasks.map((bt, idx) => {
      const at = actual.tasks[idx];
      return {
        id: bt.id,
        name: bt.name,
        baseES: bt.es,
        baseEF: bt.ef,
        baseDuration: bt.duration,
        baseCost: bt.cost,
        actualES: at.es,
        actualEF: at.ef,
        actualDuration: at.duration,
        actualCost: at.cost,
        delayPropagated: at.ef - bt.ef,
      };
    });

    return {
      bac: base.totalCost,
      baseDuration: base.totalDuration,
      actualDuration: actual.totalDuration,
      extraWeeks,
      overheadCost,
      totalDirectActual: actual.totalCost,
      totalAC,
      costDelta: totalAC - base.totalCost,
      maxWeek,
      curve,
      metrics,
      tasks: taskComparison,
    };
  }

  const api = {
    DEFAULT_TASKS,
    PRESETS,
    scheduleTasks,
    simulateScheduleScenario,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.E07 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
