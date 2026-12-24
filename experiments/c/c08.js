(function (root) {
  'use strict';

  const CASES = {
    cycle_cubic: {
      id: 'cycle_cubic',
      label: 'Ciclo de Newton · f(x) = x³ − 2x + 2',
      defaultA: -2.5,
      defaultB: 0,
      defaultX0: 0,
      defaultX1: 0.5,
      isKepler: false,
      f: (x) => x * x * x - 2 * x + 2,
      df: (x) => 3 * x * x - 2,
    },
    arctan: {
      id: 'arctan',
      label: 'Divergência de Newton · f(x) = arctg(x)',
      defaultA: -2,
      defaultB: 3,
      defaultX0: 1.5,
      defaultX1: 2.0,
      isKepler: false,
      f: (x) => Math.atan(x),
      df: (x) => 1 / (1 + x * x),
    },
    zero_deriv: {
      id: 'zero_deriv',
      label: 'Derivada nula · f(x) = x² − 1',
      defaultA: 0,
      defaultB: 2,
      defaultX0: 0,
      defaultX1: 0.5,
      isKepler: false,
      f: (x) => x * x - 1,
      df: (x) => 2 * x,
    },
    kepler_ecc: {
      id: 'kepler_ecc',
      label: 'Kepler excêntrica · E − e sen(E) − M',
      defaultA: 0,
      defaultB: 3.2,
      defaultX0: 0.2,
      defaultX1: 0.6,
      defaultE: 0.7,
      defaultM: 1.2,
      isKepler: true,
      f: (E, e, M) => E - e * Math.sin(E) - M,
      df: (E, e) => 1 - e * Math.cos(E),
    },
    kepler_circ: {
      id: 'kepler_circ',
      label: 'Kepler circular (e = 0) · E − M',
      defaultA: 0,
      defaultB: 3,
      defaultX0: 0.2,
      defaultX1: 0.8,
      defaultE: 0,
      defaultM: 1.5,
      isKepler: true,
      f: (E, e, M) => E - e * Math.sin(E) - M,
      df: (E, e) => 1 - e * Math.cos(E),
    },
  };

  function validateParams({ caseId, a, b, x0, x1, e, M, tol, maxEval }) {
    const c = CASES[caseId];
    if (!c) {
      throw new RangeError(`Caso desconhecido: "${caseId}".`);
    }
    for (const [name, val] of [['a', a], ['b', b], ['x0', x0], ['x1', x1]]) {
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        throw new TypeError(`O parâmetro ${name} deve ser um número finito.`);
      }
    }
    if (a >= b) {
      throw new RangeError('O intervalo de bisseção exige a < b.');
    }
    if (c.isKepler) {
      if (typeof e !== 'number' || !Number.isFinite(e) || e < 0 || e >= 1) {
        throw new RangeError('A excentricidade e deve estar em [0, 1).');
      }
      if (typeof M !== 'number' || !Number.isFinite(M)) {
        throw new TypeError('A anomalia média M deve ser um número finito.');
      }
    }
    if (typeof tol !== 'number' || !Number.isFinite(tol) || tol <= 0) {
      throw new RangeError('A tolerância de resíduo deve ser > 0.');
    }
    if (typeof maxEval !== 'number' || !Number.isInteger(maxEval) || maxEval < 3 || maxEval > 200) {
      throw new RangeError('O limite de avaliações deve ser um inteiro entre 3 e 200.');
    }
    return c;
  }

  function runBisection(f, { a, b, tol, maxEval }) {
    let lo = a;
    let hi = b;
    let flo = f(lo);
    let fhi = f(hi);
    let evals = 2;
    const steps = [];

    if (Math.abs(flo) <= tol) {
      steps.push({ step: 1, lo, hi, mid: lo, residual: Math.abs(flo), evals });
      return { id: 'bisection', name: 'Bisseção', status: 'converged', converged: true, root: lo, residual: Math.abs(flo), evals, error: null, steps };
    }
    if (Math.abs(fhi) <= tol) {
      steps.push({ step: 1, lo, hi, mid: hi, residual: Math.abs(fhi), evals });
      return { id: 'bisection', name: 'Bisseção', status: 'converged', converged: true, root: hi, residual: Math.abs(fhi), evals, error: null, steps };
    }
    if (flo * fhi > 0) {
      return {
        id: 'bisection',
        name: 'Bisseção',
        status: 'no_sign_change',
        converged: false,
        root: null,
        residual: null,
        evals,
        error: 'Bisseção exige mudança de sinal: f(a)·f(b) ≤ 0.',
        steps,
      };
    }

    let mid = 0.5 * (lo + hi);
    let fmid = Infinity;
    while (evals < maxEval) {
      mid = 0.5 * (lo + hi);
      fmid = f(mid);
      evals++;
      steps.push({ step: steps.length + 1, lo, hi, mid, residual: Math.abs(fmid), evals });
      if (Math.abs(fmid) <= tol) {
        return { id: 'bisection', name: 'Bisseção', status: 'converged', converged: true, root: mid, residual: Math.abs(fmid), evals, error: null, steps };
      }
      if (flo * fmid <= 0) {
        hi = mid;
        fhi = fmid;
      } else {
        lo = mid;
        flo = fmid;
      }
    }

    return {
      id: 'bisection',
      name: 'Bisseção',
      status: 'max_eval',
      converged: false,
      root: mid,
      residual: Math.abs(fmid),
      evals,
      error: `Limite de ${maxEval} avaliações atingido.`,
      steps,
    };
  }

  function runSecant(f, { x0, x1, tol, maxEval }) {
    let a = x0;
    let b = x1;
    let fa = f(a);
    let fb = f(b);
    let evals = 2;
    const steps = [{ step: 0, xPrev: a, xCurr: b, fxPrev: fa, fxCurr: fb, residual: Math.abs(fb), evals }];

    if (Math.abs(fa) <= tol) {
      return { id: 'secant', name: 'Secante', status: 'converged', converged: true, root: a, residual: Math.abs(fa), evals: 1, error: null, steps };
    }
    if (Math.abs(fb) <= tol) {
      return { id: 'secant', name: 'Secante', status: 'converged', converged: true, root: b, residual: Math.abs(fb), evals, error: null, steps };
    }

    while (evals < maxEval) {
      const denom = fb - fa;
      if (!Number.isFinite(denom) || Math.abs(denom) < 1e-15) {
        return {
          id: 'secant',
          name: 'Secante',
          status: 'zero_denominator',
          converged: false,
          root: b,
          residual: Math.abs(fb),
          evals,
          error: 'Denominador nulo na secante: f(x_k) − f(x_{k−1}) ≈ 0.',
          steps,
        };
      }
      const next = b - fb * ((b - a) / denom);
      if (!Number.isFinite(next) || Math.abs(next) > 1e8) {
        return {
          id: 'secant',
          name: 'Secante',
          status: 'diverged',
          converged: false,
          root: b,
          residual: Math.abs(fb),
          evals,
          error: 'Secante divergiu para fora do domínio numérico.',
          steps,
        };
      }
      const fnext = f(next);
      evals++;
      steps.push({ step: steps.length, xPrev: b, xCurr: next, fxPrev: fb, fxCurr: fnext, residual: Math.abs(fnext), evals });
      a = b;
      fa = fb;
      b = next;
      fb = fnext;
      if (Math.abs(fb) <= tol) {
        return { id: 'secant', name: 'Secante', status: 'converged', converged: true, root: b, residual: Math.abs(fb), evals, error: null, steps };
      }
    }

    return {
      id: 'secant',
      name: 'Secante',
      status: 'max_eval',
      converged: false,
      root: b,
      residual: Math.abs(fb),
      evals,
      error: `Limite de ${maxEval} avaliações atingido (estagnada ou lenta).`,
      steps,
    };
  }

  function runNewton(f, df, { x0, tol, maxEval }) {
    let x = x0;
    let fx = f(x);
    let evals = 1;
    const steps = [{ step: 0, x, fx, dfx: null, xNext: null, residual: Math.abs(fx), evals }];

    if (Math.abs(fx) <= tol) {
      return { id: 'newton', name: 'Newton', status: 'converged', converged: true, root: x, residual: Math.abs(fx), evals, error: null, steps };
    }

    while (evals + 2 <= maxEval) {
      const dfx = df(x);
      evals++;
      if (!Number.isFinite(dfx) || Math.abs(dfx) < 1e-15) {
        return {
          id: 'newton',
          name: 'Newton',
          status: 'zero_derivative',
          converged: false,
          root: x,
          residual: Math.abs(fx),
          evals,
          error: `Derivada nula em x = ${x.toFixed(4)}: f'(x) ≈ 0.`,
          steps,
        };
      }
      const next = x - fx / dfx;
      if (!Number.isFinite(next) || Math.abs(next) > 1e8) {
        return {
          id: 'newton',
          name: 'Newton',
          status: 'diverged',
          converged: false,
          root: x,
          residual: Math.abs(fx),
          evals,
          error: 'Newton divergiu para fora do domínio numérico.',
          steps,
        };
      }
      const fnext = f(next);
      evals++;
      steps.push({ step: steps.length, x, fx, dfx, xNext: next, residual: Math.abs(fnext), evals });
      x = next;
      fx = fnext;
      if (Math.abs(fx) <= tol) {
        return { id: 'newton', name: 'Newton', status: 'converged', converged: true, root: x, residual: Math.abs(fx), evals, error: null, steps };
      }
    }

    return {
      id: 'newton',
      name: 'Newton',
      status: 'max_eval',
      converged: false,
      root: x,
      residual: Math.abs(fx),
      evals,
      error: `Limite de ${maxEval} avaliações atingido (ciclo ou divergência).`,
      steps,
    };
  }

  function runSecantHistorical2014(f, { a, b, tol = 1e-8, maxEval = 40 } = {}) {
    let xPrev = a;
    let xCurr = b;
    let fPrev = f(xPrev);
    let fCurr = f(xCurr);
    let evals = 2;

    if (fPrev * fCurr > 0) {
      return {
        id: 'secant_2014',
        name: 'Secante (versão de 2014)',
        status: 'rejected_bracket',
        converged: false,
        root: null,
        residual: null,
        evals,
        guardTriggered: false,
        attemptedDivisionAfterGuard: false,
        steps: [],
      };
    }

    const frozenDivf = fCurr - fPrev;
    const steps = [{ step: 0, xPrev, xCurr, fxPrev: fPrev, fxCurr: fCurr, residual: Math.abs(fCurr), evals }];
    let guardTriggered = false;
    let attemptedDivisionAfterGuard = false;

    while (Math.abs(fCurr) > tol && evals < maxEval) {
      if (Math.abs(frozenDivf) <= 2e-11) {
        guardTriggered = true;
        attemptedDivisionAfterGuard = true;
      }
      const next = (xPrev * fCurr - xCurr * fPrev) / (fCurr - fPrev);
      if (!Number.isFinite(next)) {
        return {
          id: 'secant_2014',
          name: 'Secante (versão de 2014)',
          status: 'nan_or_inf',
          converged: false,
          root: next,
          residual: null,
          evals,
          guardTriggered,
          attemptedDivisionAfterGuard,
          steps,
        };
      }
      const fNext = f(next);
      evals++;
      steps.push({ step: steps.length, xPrev: xCurr, xCurr: next, fxPrev: fCurr, fxCurr: fNext, residual: Math.abs(fNext), evals });
      xPrev = xCurr;
      fPrev = fCurr;
      xCurr = next;
      fCurr = fNext;
    }

    const converged = Math.abs(fCurr) <= tol;
    return {
      id: 'secant_2014',
      name: 'Secante (versão de 2014)',
      status: converged ? 'converged' : 'max_eval',
      converged,
      root: xCurr,
      residual: Math.abs(fCurr),
      evals,
      guardTriggered,
      attemptedDivisionAfterGuard,
      steps,
    };
  }

  function compareRootFinders({
    caseId = 'cycle_cubic',
    a = CASES.cycle_cubic.defaultA,
    b = CASES.cycle_cubic.defaultB,
    x0 = CASES.cycle_cubic.defaultX0,
    x1 = CASES.cycle_cubic.defaultX1,
    e = 0.7,
    M = 1.2,
    tol = 1e-8,
    maxEval = 40,
  } = {}) {
    const c = validateParams({ caseId, a, b, x0, x1, e, M, tol, maxEval });
    const f = c.isKepler ? (x) => c.f(x, e, M) : c.f;
    const df = c.isKepler ? (x) => c.df(x, e) : c.df;

    const bisection = runBisection(f, { a, b, tol, maxEval });
    const secant = runSecant(f, { x0, x1, tol, maxEval });
    const newton = runNewton(f, df, { x0, tol, maxEval });

    return {
      caseInfo: c,
      a,
      b,
      x0,
      x1,
      e,
      M,
      tol,
      maxEval,
      f,
      bisection,
      secant,
      newton,
    };
  }

  const api = {
    CASES,
    runBisection,
    runSecant,
    runSecantHistorical2014,
    runNewton,
    compareRootFinders,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.C08 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
