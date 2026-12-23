(function (root) {
  'use strict';

  const TARGET_FUNCTIONS = {
    sine: {
      id: 'sine',
      label: 'f(x) = sen(x) em [−3, 3]',
      a: -3,
      b: 3,
      eval: (x) => Math.sin(x),
    },
    runge: {
      id: 'runge',
      label: 'f(x) = 1 / (1 + 25x²) · Runge em [−1, 1]',
      a: -1,
      b: 1,
      eval: (x) => 1 / (1 + 25 * x * x),
    },
    cubic: {
      id: 'cubic',
      label: 'f(x) = x³ − 2x em [−2, 2]',
      a: -2,
      b: 2,
      eval: (x) => x * x * x - 2 * x,
    },
  };

  function validateNodes(nodes) {
    if (!Array.isArray(nodes) || nodes.length < 2) {
      throw new RangeError('São necessários pelo menos 2 nós distintos para interpolar.');
    }
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      if (!p || typeof p.x !== 'number' || typeof p.y !== 'number' || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
        throw new TypeError('Todos os nós (x, y) devem ser números finitos.');
      }
      for (let j = i + 1; j < nodes.length; j++) {
        if (Math.abs(p.x - nodes[j].x) <= 1e-12) {
          throw new RangeError(`Abscissa duplicada detectada em x = ${p.x}. Os nós devem ser distintos.`);
        }
      }
    }
  }

  function sampleNodes(targetId = 'sine', count = 5) {
    const fn = TARGET_FUNCTIONS[targetId];
    if (!fn) {
      throw new RangeError(`Função conhecida desconhecida: "${targetId}".`);
    }
    if (!Number.isInteger(count) || count < 2 || count > 20) {
      throw new RangeError('O número de nós deve ser um inteiro entre 2 e 20.');
    }
    const nodes = [];
    for (let i = 0; i < count; i++) {
      const x = fn.a + ((fn.b - fn.a) * i) / (count - 1);
      nodes.push({ x, y: fn.eval(x) });
    }
    return nodes;
  }

  function lagrangeBasis(nodes, j, x) {
    let val = 1;
    const xj = nodes[j].x;
    for (let i = 0; i < nodes.length; i++) {
      if (i !== j) {
        val *= (x - nodes[i].x) / (xj - nodes[i].x);
      }
    }
    return val;
  }

  function lagrangeEval(nodes, x) {
    validateNodes(nodes);
    let sum = 0;
    for (let j = 0; j < nodes.length; j++) {
      sum += nodes[j].y * lagrangeBasis(nodes, j, x);
    }
    return sum;
  }

  function newtonDividedDifferences(nodes) {
    validateNodes(nodes);
    const n = nodes.length;
    const table = Array.from({ length: n }, (_, i) => {
      const row = new Array(n).fill(null);
      row[0] = nodes[i].y;
      return row;
    });
    for (let col = 1; col < n; col++) {
      for (let row = 0; row < n - col; row++) {
        table[row][col] = (table[row + 1][col - 1] - table[row][col - 1]) / (nodes[row + col].x - nodes[row].x);
      }
    }
    return { coeffs: table[0].slice(), table };
  }

  function newtonEval(nodes, coeffs, x) {
    let acc = coeffs[coeffs.length - 1];
    for (let i = coeffs.length - 2; i >= 0; i--) {
      acc = acc * (x - nodes[i].x) + coeffs[i];
    }
    return acc;
  }

  function vandermondeCoeffs(nodes) {
    validateNodes(nodes);
    const n = nodes.length;
    const aug = Array.from({ length: n }, (_, i) => {
      const row = new Array(n + 1);
      let pow = 1;
      for (let j = 0; j < n; j++) {
        row[j] = pow;
        pow *= nodes[i].x;
      }
      row[n] = nodes[i].y;
      return row;
    });

    for (let k = 0; k < n; k++) {
      let bestRow = k;
      for (let r = k + 1; r < n; r++) {
        if (Math.abs(aug[r][k]) > Math.abs(aug[bestRow][k])) bestRow = r;
      }
      if (bestRow !== k) {
        const tmp = aug[k];
        aug[k] = aug[bestRow];
        aug[bestRow] = tmp;
      }
      const pivot = aug[k][k];
      if (Math.abs(pivot) <= 1e-14) {
        throw new RangeError('Sistema de Vandermonde numericamente singular.');
      }
      for (let i = k + 1; i < n; i++) {
        const f = aug[i][k] / pivot;
        for (let j = k; j <= n; j++) {
          aug[i][j] -= f * aug[k][j];
        }
      }
    }

    const coeffs = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let sum = aug[i][n];
      for (let j = i + 1; j < n; j++) {
        sum -= aug[i][j] * coeffs[j];
      }
      coeffs[i] = sum / aug[i][i];
    }
    return coeffs;
  }

  function vandermondeEval(coeffs, x) {
    let acc = 0;
    for (let i = coeffs.length - 1; i >= 0; i--) {
      acc = acc * x + coeffs[i];
    }
    return acc;
  }

  function compareInterpolants({ nodes, targetId = null, gridSize = 120 } = {}) {
    validateNodes(nodes);
    if (!Number.isInteger(gridSize) || gridSize < 10) {
      throw new RangeError('O tamanho da grade independente deve ser inteiro ≥ 10.');
    }
    const targetFn = targetId ? TARGET_FUNCTIONS[targetId] : null;
    if (targetId && !targetFn) {
      throw new RangeError(`Função conhecida desconhecida: "${targetId}".`);
    }

    const { coeffs: newtonCoeffs, table: dividedTable } = newtonDividedDifferences(nodes);
    const vanderCoeffs = vandermondeCoeffs(nodes);

    let maxNodeError = 0;
    for (const p of nodes) {
      const pL = lagrangeEval(nodes, p.x);
      const pN = newtonEval(nodes, newtonCoeffs, p.x);
      const pV = vandermondeEval(vanderCoeffs, p.x);
      maxNodeError = Math.max(maxNodeError, Math.abs(pL - p.y), Math.abs(pN - p.y), Math.abs(pV - p.y));
    }

    const xs = nodes.map((p) => p.x);
    const xMin = targetFn ? Math.min(targetFn.a, ...xs) : Math.min(...xs);
    const xMax = targetFn ? Math.max(targetFn.b, ...xs) : Math.max(...xs);

    let maxDiffLN = 0;
    let maxDiffLV = 0;
    let maxTargetError = targetFn ? 0 : null;
    const grid = [];

    for (let i = 0; i < gridSize; i++) {
      const x = xMin + ((xMax - xMin) * i) / (gridSize - 1);
      const yL = lagrangeEval(nodes, x);
      const yN = newtonEval(nodes, newtonCoeffs, x);
      const yV = vandermondeEval(vanderCoeffs, x);
      maxDiffLN = Math.max(maxDiffLN, Math.abs(yL - yN));
      maxDiffLV = Math.max(maxDiffLV, Math.abs(yL - yV));
      const yTrue = targetFn ? targetFn.eval(x) : null;
      const errTarget = targetFn ? Math.abs(yL - yTrue) : null;
      if (targetFn) maxTargetError = Math.max(maxTargetError, errTarget);
      grid.push({ x, yL, yN, yV, yTrue, errTarget });
    }

    return {
      nodes,
      degree: nodes.length - 1,
      newtonCoeffs,
      dividedTable,
      vanderCoeffs,
      maxNodeError,
      maxDiffLN,
      maxDiffLV,
      maxTargetError,
      grid,
      domain: { xMin, xMax },
    };
  }

  const api = {
    TARGET_FUNCTIONS,
    validateNodes,
    sampleNodes,
    lagrangeBasis,
    lagrangeEval,
    newtonDividedDifferences,
    newtonEval,
    vandermondeCoeffs,
    vandermondeEval,
    compareInterpolants,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.C07 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
