(function (root) {
  'use strict';

  function keplerF(E, e, M) {
    return E - e * Math.sin(E) - M;
  }

  function keplerDF(E, e) {
    return 1 - e * Math.cos(E);
  }

  function historicalInitialGuess(M, e) {
    return M + e * Math.sin(M) + (e * e / 2) * Math.sin(2 * M);
  }

  function resolveInitialGuess(M, e, guessMode = 'series') {
    if (guessMode === 'series') return historicalInitialGuess(M, e);
    if (guessMode === 'M') return M;
    if (guessMode === 'pi') return Math.PI;
    throw new RangeError(`Modo de chute inicial desconhecido: "${guessMode}".`);
  }

  function validateParams({ M, e, tol = 1e-6, maxIter = 50, E0 }) {
    if (typeof M !== 'number' || !Number.isFinite(M)) {
      throw new TypeError('A anomalia média M deve ser um número finito.');
    }
    if (typeof e !== 'number' || !Number.isFinite(e) || e < 0 || e >= 1) {
      throw new RangeError('A excentricidade e deve ser um número finito em [0, 1).');
    }
    if (typeof tol !== 'number' || !Number.isFinite(tol) || tol <= 0) {
      throw new RangeError('A tolerância deve ser um número finito > 0.');
    }
    if (typeof maxIter !== 'number' || !Number.isInteger(maxIter) || maxIter < 1 || maxIter > 200) {
      throw new RangeError('O máximo de iterações deve ser um inteiro entre 1 e 200.');
    }
    if (E0 !== undefined && (typeof E0 !== 'number' || !Number.isFinite(E0))) {
      throw new TypeError('O chute inicial E₀ deve ser um número finito.');
    }
  }

  /**
   * Reproduces the 2021 orbital exercise bug:
   * E_0 = E is assigned before checking abs(E - E_0) < tol, so reportedDelta === 0
   * and the loop exits on iteration 1 regardless of residual.
   */
  function solveHistoricalBuggy({ M, e, tol = 1e-6, maxIter = 50, E0 } = {}) {
    validateParams({ M, e, tol, maxIter, E0 });
    let E_0 = E0 !== undefined ? E0 : historicalInitialGuess(M, e);
    const history = [{ iter: 0, E: E_0, delta: null, residual: Math.abs(keplerF(E_0, e, M)) }];

    let E = E_0;
    let trueDelta = 0;
    let reportedDelta = 0;
    let iterations = 0;
    let converged = false;

    for (let i = 0; i < maxIter; i++) {
      const df = keplerDF(E_0, e);
      E = E_0 + (M + e * Math.sin(E_0) - E_0) / df;
      trueDelta = Math.abs(E - E_0);
      E_0 = E; // historical bug: overwrites E_0 before checking convergence
      iterations = i + 1;
      reportedDelta = Math.abs(E - E_0);
      history.push({ iter: iterations, E, delta: trueDelta, reportedDelta, residual: Math.abs(keplerF(E, e, M)) });
      if (reportedDelta < tol) {
        converged = true;
        break;
      }
    }

    return {
      converged,
      stoppedEarly: iterations === 1,
      iterations,
      E,
      reportedDelta,
      trueDelta,
      residual: Math.abs(keplerF(E, e, M)),
      history,
    };
  }

  function solveNewtonCorrect({ M, e, tol = 1e-6, maxIter = 50, E0 } = {}) {
    validateParams({ M, e, tol, maxIter, E0 });
    let E_0 = E0 !== undefined ? E0 : historicalInitialGuess(M, e);
    const history = [{ iter: 0, E: E_0, delta: null, residual: Math.abs(keplerF(E_0, e, M)) }];

    let E = E_0;
    let converged = false;
    let iterations = 0;

    for (let i = 0; i < maxIter; i++) {
      const f = keplerF(E_0, e, M);
      const df = keplerDF(E_0, e);
      E = E_0 - f / df;
      const delta = Math.abs(E - E_0);
      const residual = Math.abs(keplerF(E, e, M));
      iterations = i + 1;
      history.push({ iter: iterations, E, delta, residual });
      E_0 = E;
      if (delta < tol && residual < tol) {
        converged = true;
        break;
      }
    }

    return {
      converged,
      iterations,
      E,
      residual: Math.abs(keplerF(E, e, M)),
      history,
    };
  }

  function solveBisectionReference({ M, e, tol = 1e-12, maxIter = 120 } = {}) {
    validateParams({ M, e, tol, maxIter });
    let lo = M - e - 1;
    let hi = M + e + 1;
    let flo = keplerF(lo, e, M);
    let mid = 0.5 * (lo + hi);
    let iterations = 0;

    for (let i = 0; i < maxIter; i++) {
      mid = 0.5 * (lo + hi);
      const fmid = keplerF(mid, e, M);
      iterations = i + 1;
      if (Math.abs(fmid) < tol || 0.5 * (hi - lo) < tol) {
        break;
      }
      if (flo * fmid <= 0) {
        hi = mid;
      } else {
        lo = mid;
        flo = fmid;
      }
    }

    return {
      converged: Math.abs(keplerF(mid, e, M)) < 1e-10,
      iterations,
      E: mid,
      residual: Math.abs(keplerF(mid, e, M)),
    };
  }

  function compareKepler({ M = 1.2, e = 0.9, tol = 1e-6, maxIter = 50, guessMode = 'series' } = {}) {
    validateParams({ M, e, tol, maxIter });
    const E0 = resolveInitialGuess(M, e, guessMode);
    const buggy = solveHistoricalBuggy({ M, e, tol, maxIter, E0 });
    const newton = solveNewtonCorrect({ M, e, tol, maxIter, E0 });
    const reference = solveBisectionReference({ M, e });
    return {
      M,
      e,
      tol,
      maxIter,
      guessMode,
      E0,
      buggy,
      newton,
      reference,
      hiddenError: Math.abs(buggy.E - reference.E),
    };
  }

  const api = {
    keplerF,
    keplerDF,
    historicalInitialGuess,
    solveHistoricalBuggy,
    solveNewtonCorrect,
    solveBisectionReference,
    compareKepler,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.C04 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
