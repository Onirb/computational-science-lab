(function (root) {
  'use strict';

  const PRECISIONS = {
    f64: 'Float64 (precisão dupla nativa)',
    f32: 'Float32 (precisão simples IEEE 754)',
    sig6: '6 dígitos significativos',
    sig4: '4 dígitos significativos',
  };

  function roundPrec(v, precision = 'f32') {
    if (!PRECISIONS[precision]) {
      throw new RangeError(`Precisão desconhecida: "${precision}".`);
    }
    if (!Number.isFinite(v)) return v;
    if (v === 0) return 0;
    if (precision === 'f64') return v;
    if (precision === 'f32') return Math.fround(v);
    if (precision === 'sig6') return Number(v.toPrecision(6));
    return Number(v.toPrecision(4));
  }

  function buildPreset(presetId = 'tiny2x2', eps = 1e-7) {
    if (typeof eps !== 'number' || !Number.isFinite(eps)) {
      throw new TypeError('O parâmetro ε deve ser um número finito.');
    }
    if (presetId === 'tiny2x2') {
      return {
        id: 'tiny2x2',
        label: '2×2 com pivô pequeno ε',
        A: [[eps, 1], [1, 1]],
        b: [1 + eps, 2],
        exactX: [1, 1],
      };
    }
    if (presetId === 'tiny3x3') {
      const A = [[eps, 1, 1], [1, 1, 2], [2, 1, 1]];
      const exactX = [1, 2, -1];
      const b = A.map((row) => row.reduce((acc, v, j) => acc + v * exactX[j], 0));
      return {
        id: 'tiny3x3',
        label: '3×3 com pivô pequeno ε',
        A,
        b,
        exactX,
      };
    }
    if (presetId === 'singular') {
      return {
        id: 'singular',
        label: 'Sistema singular (linhas proporcionais)',
        A: [[1, 2], [2, 4]],
        b: [3, 7],
        exactX: null,
      };
    }
    throw new RangeError(`Sistema predefinido desconhecido: "${presetId}".`);
  }

  function validateSystem(A, b, precision) {
    if (!PRECISIONS[precision]) {
      throw new RangeError(`Precisão desconhecida: "${precision}".`);
    }
    if (!Array.isArray(A) || A.length === 0 || !Array.isArray(b) || b.length !== A.length) {
      throw new TypeError('A matriz A e o vetor b devem ter dimensões compatíveis e não vazias.');
    }
    const n = A.length;
    for (let i = 0; i < n; i++) {
      if (!Array.isArray(A[i]) || A[i].length !== n) {
        throw new TypeError('A matriz A deve ser quadrada.');
      }
      for (let j = 0; j < n; j++) {
        if (typeof A[i][j] !== 'number' || !Number.isFinite(A[i][j])) {
          throw new TypeError('Todos os coeficientes da matriz A devem ser finitos.');
        }
      }
      if (typeof b[i] !== 'number' || !Number.isFinite(b[i])) {
        throw new TypeError('Todos os termos do vetor b devem ser finitos.');
      }
    }
  }

  function cloneAug(aug) {
    return aug.map((row) => row.slice());
  }

  function gaussianElimination(A, b, { pivoting = true, precision = 'f32', pivotThreshold = 1 } = {}) {
    validateSystem(A, b, precision);
    if (typeof pivotThreshold !== 'number' || !Number.isFinite(pivotThreshold) || pivotThreshold < 1) {
      throw new RangeError('O limiar de pivoteamento deve ser um número finito >= 1.');
    }
    const n = A.length;
    const aug = A.map((row, i) => [...row.map((v) => roundPrec(v, precision)), roundPrec(b[i], precision)]);
    const steps = [{ kind: 'init', desc: 'Matriz aumentada inicial [A | b]', aug: cloneAug(aug), pivotRow: 0, swappedWith: null }];

    for (let k = 0; k < n; k++) {
      let pivotRow = k;
      if (pivoting) {
        let best = Math.abs(aug[k][k]);
        for (let r = k + 1; r < n; r++) {
          if (Math.abs(aug[r][k]) > pivotThreshold * best) {
            best = Math.abs(aug[r][k]);
            pivotRow = r;
          }
        }
        if (pivotRow !== k) {
          const tmp = aug[k];
          aug[k] = aug[pivotRow];
          aug[pivotRow] = tmp;
          steps.push({
            kind: 'swap',
            desc: `Troca da linha ${k + 1} com a linha ${pivotRow + 1} (maior |pivô| = ${Math.abs(aug[k][k]).toExponential(2)})`,
            aug: cloneAug(aug),
            pivotRow: k,
            swappedWith: pivotRow,
          });
        }
      }

      const pivot = aug[k][k];
      if (!Number.isFinite(pivot) || Math.abs(pivot) <= 1e-15) {
        return {
          ok: false,
          singular: true,
          error: 'Sistema singular ou pivô nulo detectado durante a eliminação.',
          x: null,
          residualInf: null,
          steps,
        };
      }

      for (let i = k + 1; i < n; i++) {
        const factor = roundPrec(aug[i][k] / pivot, precision);
        aug[i][k] = 0;
        for (let j = k + 1; j <= n; j++) {
          const prod = roundPrec(factor * aug[k][j], precision);
          aug[i][j] = roundPrec(aug[i][j] - prod, precision);
        }
        steps.push({
          kind: 'elim',
          desc: `L${i + 1} ← L${i + 1} − (${factor.toExponential(2)})·L${k + 1}`,
          aug: cloneAug(aug),
          pivotRow: k,
          swappedWith: null,
        });
      }
    }

    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let sum = aug[i][n];
      for (let j = i + 1; j < n; j++) {
        const prod = roundPrec(aug[i][j] * x[j], precision);
        sum = roundPrec(sum - prod, precision);
      }
      if (!Number.isFinite(aug[i][i]) || Math.abs(aug[i][i]) <= 1e-15) {
        return {
          ok: false,
          singular: true,
          error: 'Sistema singular detectado na retrosubstituição.',
          x: null,
          residualInf: null,
          steps,
        };
      }
      x[i] = roundPrec(sum / aug[i][i], precision);
    }

    let residualInf = 0;
    for (let i = 0; i < n; i++) {
      let ax = 0;
      for (let j = 0; j < n; j++) {
        ax += A[i][j] * x[j];
      }
      residualInf = Math.max(residualInf, Math.abs(ax - b[i]));
    }

    return {
      ok: true,
      singular: false,
      error: null,
      x,
      residualInf,
      steps,
    };
  }

  function maxError(x, exactX) {
    if (!x || !exactX) return null;
    let err = 0;
    for (let i = 0; i < exactX.length; i++) {
      err = Math.max(err, Math.abs(x[i] - exactX[i]));
    }
    return err;
  }

  function compareElimination({ preset = 'tiny2x2', eps = 1e-7, precision = 'f32' } = {}) {
    const sys = buildPreset(preset, eps);
    const noPivot = gaussianElimination(sys.A, sys.b, { pivoting: false, precision });
    const withPivot = gaussianElimination(sys.A, sys.b, { pivoting: true, precision });
    return {
      sys,
      eps,
      precision,
      noPivot: { ...noPivot, errorInf: maxError(noPivot.x, sys.exactX) },
      withPivot: { ...withPivot, errorInf: maxError(withPivot.x, sys.exactX) },
    };
  }

  const api = {
    PRECISIONS,
    roundPrec,
    buildPreset,
    gaussianElimination,
    compareElimination,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.C06 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
