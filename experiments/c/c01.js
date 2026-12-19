(function (root) {
  'use strict';

  const FUNCTIONS = {
    cubic: {
      id: 'cubic',
      label: 'f(x) = x³ − 2x',
      defaultA: -2,
      defaultB: 2,
      eval: (x) => x * x * x - 2 * x,
      antiderivative: (x) => 0.25 * x * x * x * x - x * x,
      rootsInRange: (lo, hi) => {
        const s = Math.SQRT2;
        return [-s, 0, s].filter((r) => r > lo && r < hi);
      },
    },
    square: {
      id: 'square',
      label: 'f(x) = x²',
      defaultA: 0,
      defaultB: 2,
      eval: (x) => x * x,
      antiderivative: (x) => (x * x * x) / 3,
      rootsInRange: (lo, hi) => (0 > lo && 0 < hi ? [0] : []),
    },
    sine: {
      id: 'sine',
      label: 'f(x) = sen(x)',
      defaultA: -Math.PI,
      defaultB: Math.PI,
      eval: (x) => Math.sin(x),
      antiderivative: (x) => -Math.cos(x),
      rootsInRange: (lo, hi) => {
        const roots = [];
        const kMin = Math.ceil(lo / Math.PI);
        const kMax = Math.floor(hi / Math.PI);
        for (let k = kMin; k <= kMax; k++) {
          const r = k * Math.PI;
          if (r > lo && r < hi) roots.push(r);
        }
        return roots;
      },
    },
  };

  const METHODS = [
    { id: 'midpoint', name: 'Retângulos (ponto médio)', rule: 'Qualquer n ≥ 1' },
    { id: 'trapezoid', name: 'Trapézio composta', rule: 'Qualquer n ≥ 1' },
    { id: 'simpson13', name: 'Simpson 1/3 composta', rule: 'n par (n ≥ 2)' },
    { id: 'simpson38', name: 'Simpson 3/8 composta', rule: 'n múltiplo de 3 (n ≥ 3)' },
  ];

  /**
   * Validates integration inputs and returns the resolved function descriptor.
   */
  function validateInputs(fnId, a, b, n) {
    const fn = FUNCTIONS[fnId];
    if (!fn) {
      throw new RangeError(`Função desconhecida: "${fnId}".`);
    }
    if (typeof a !== 'number' || !Number.isFinite(a)) {
      throw new TypeError('O limite inferior "a" deve ser um número finito.');
    }
    if (typeof b !== 'number' || !Number.isFinite(b)) {
      throw new TypeError('O limite superior "b" deve ser um número finito.');
    }
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) {
      throw new RangeError('O número de subintervalos "n" deve ser um inteiro ≥ 1.');
    }
    if (n > 10000) {
      throw new RangeError('O número de subintervalos "n" deve ser ≤ 10000.');
    }
    return fn;
  }

  /**
   * Computes exact analytical net integral and signed/geometric areas.
   */
  function analyticalIntegral(fnId, a, b) {
    const fn = FUNCTIONS[fnId];
    if (!fn) {
      throw new RangeError(`Função desconhecida: "${fnId}".`);
    }
    if (typeof a !== 'number' || !Number.isFinite(a) || typeof b !== 'number' || !Number.isFinite(b)) {
      throw new TypeError('Os limites "a" e "b" devem ser números finitos.');
    }

    const net = fn.antiderivative(b) - fn.antiderivative(a);
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const breaks = [lo, ...fn.rootsInRange(lo, hi), hi];

    let positive = 0;
    let negative = 0;
    for (let i = 0; i < breaks.length - 1; i++) {
      const x0 = breaks[i];
      const x1 = breaks[i + 1];
      const seg = fn.antiderivative(x1) - fn.antiderivative(x0);
      if (seg >= 0) positive += seg;
      else negative += Math.abs(seg);
    }

    return {
      net,
      geometric: positive + negative,
      positive,
      negative,
      inverted: a > b,
    };
  }

  /**
   * Computes a composite numerical integral using the requested method.
   * Throws an explicit Error when inputs or method constraints are invalid.
   */
  function integrate({ fn: fnId, a, b, n, method }) {
    const fn = validateInputs(fnId, a, b, n);
    const h = (b - a) / n;
    const nodes = new Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const x = a + i * h;
      nodes[i] = { x, y: fn.eval(x) };
    }

    let value = 0;
    if (method === 'midpoint') {
      for (let i = 0; i < n; i++) {
        value += fn.eval(a + (i + 0.5) * h);
      }
      value *= h;
    } else if (method === 'trapezoid') {
      let sum = 0.5 * (nodes[0].y + nodes[n].y);
      for (let i = 1; i < n; i++) {
        sum += nodes[i].y;
      }
      value = h * sum;
    } else if (method === 'simpson13') {
      if (n < 2 || n % 2 !== 0) {
        throw new RangeError('Simpson 1/3 composta exige n par (n ≥ 2).');
      }
      let sum = nodes[0].y + nodes[n].y;
      for (let i = 1; i < n; i++) {
        sum += (i % 2 === 0 ? 2 : 4) * nodes[i].y;
      }
      value = (h / 3) * sum;
    } else if (method === 'simpson38') {
      if (n < 3 || n % 3 !== 0) {
        throw new RangeError('Simpson 3/8 composta exige n múltiplo de 3 (n ≥ 3).');
      }
      let sum = nodes[0].y + nodes[n].y;
      for (let i = 1; i < n; i++) {
        sum += (i % 3 === 0 ? 2 : 3) * nodes[i].y;
      }
      value = ((3 * h) / 8) * sum;
    } else {
      throw new RangeError(`Método de integração desconhecido: "${method}".`);
    }

    return { value, h, nodes, method };
  }

  /**
   * Evaluates all four numerical methods against the analytical integral.
   * Method-specific parity/divisibility errors are captured per row.
   */
  function compareMethods(fnId, a, b, n) {
    validateInputs(fnId, a, b, n);
    const analytical = analyticalIntegral(fnId, a, b);

    const results = METHODS.map((m) => {
      try {
        const res = integrate({ fn: fnId, a, b, n, method: m.id });
        return {
          id: m.id,
          name: m.name,
          rule: m.rule,
          ok: true,
          value: res.value,
          absError: Math.abs(res.value - analytical.net),
          h: res.h,
          nodes: res.nodes,
          error: null,
        };
      } catch (err) {
        return {
          id: m.id,
          name: m.name,
          rule: m.rule,
          ok: false,
          value: null,
          absError: null,
          h: (b - a) / n,
          nodes: null,
          error: err.message,
        };
      }
    });

    return { analytical, results };
  }

  const api = {
    FUNCTIONS,
    METHODS,
    validateInputs,
    analyticalIntegral,
    integrate,
    compareMethods,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.C01 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
