(function (root) {
  'use strict';

  const KERNELS = {
    identity: {
      id: 'identity',
      name: 'Identidade',
      category: 'Controle',
      matrix: [
        [0, 0, 0],
        [0, 1, 0],
        [0, 0, 0],
      ],
      description: 'Mantém apenas o pixel central sem alteração (referência neutra).',
    },
    box_blur: {
      id: 'box_blur',
      name: 'Média 3×3 (Box blur)',
      category: 'Suavização',
      matrix: [
        [1 / 9, 1 / 9, 1 / 9],
        [1 / 9, 1 / 9, 1 / 9],
        [1 / 9, 1 / 9, 1 / 9],
      ],
      description: 'Suaviza ruído local mantendo média constante em regiões uniformes.',
    },
    gaussian: {
      id: 'gaussian',
      name: 'Gaussiano 3×3',
      category: 'Suavização',
      matrix: [
        [1 / 16, 2 / 16, 1 / 16],
        [2 / 16, 4 / 16, 2 / 16],
        [1 / 16, 2 / 16, 1 / 16],
      ],
      description: 'Suavização isotrópica ponderada pelo centro (simétrico a 180°).',
    },
    sobel_x: {
      id: 'sobel_x',
      name: 'Sobel X (bordas verticais)',
      category: 'Bordas',
      matrix: [
        [-1, 0, 1],
        [-2, 0, 2],
        [-1, 0, 1],
      ],
      description: 'Gradiente horizontal assimétrico: inverter 180° troca o sinal do mapa.',
    },
    sobel_y: {
      id: 'sobel_y',
      name: 'Sobel Y (bordas horizontais)',
      category: 'Bordas',
      matrix: [
        [-1, -2, -1],
        [0, 0, 0],
        [1, 2, 1],
      ],
      description: 'Gradiente vertical assimétrico: sensível a transições de brilho cima-baixo.',
    },
    laplacian: {
      id: 'laplacian',
      name: 'Laplaciano (segunda derivada)',
      category: 'Bordas',
      matrix: [
        [0, 1, 0],
        [1, -4, 1],
        [0, 1, 0],
      ],
      description: 'Detecta variações isotrópicas rápidas (bojo e braços espirais). Simétrico.',
    },
    sharpen: {
      id: 'sharpen',
      name: 'Realce (Sharpen)',
      category: 'Realce',
      matrix: [
        [0, -1, 0],
        [-1, 5, -1],
        [0, -1, 0],
      ],
      description: 'Amplifica o contraste local subtraindo vizinhos imediatos do centro.',
    },
    emboss: {
      id: 'emboss',
      name: 'Relevo (Emboss)',
      category: 'Direcional',
      matrix: [
        [-2, -1, 0],
        [-1, 1, 1],
        [0, 1, 2],
      ],
      description: 'Filtro assimétrico diagonal que evidencia diferenças entre correlação e convolução.',
    },
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function validateKernel(matrix) {
    if (!Array.isArray(matrix) || matrix.length !== 3) {
      throw new Error('O núcleo deve ser uma matriz 3×3.');
    }
    const clean = [];
    for (let r = 0; r < 3; r++) {
      if (!Array.isArray(matrix[r]) || matrix[r].length !== 3) {
        throw new Error(`Linha ${r} do núcleo deve conter exatamente 3 valores.`);
      }
      const row = [];
      for (let c = 0; c < 3; c++) {
        const v = Number(matrix[r][c]);
        if (!Number.isFinite(v)) {
          throw new Error(`Valor inválido no núcleo em (${r}, ${c}): não é finito.`);
        }
        row.push(v);
      }
      clean.push(row);
    }
    return clean;
  }

  function validateImage(grid) {
    if (!Array.isArray(grid) || grid.length < 3) {
      throw new Error('A imagem deve ter pelo menos 3 linhas.');
    }
    const cols = Array.isArray(grid[0]) ? grid[0].length : 0;
    if (cols < 3) {
      throw new Error('A imagem deve ter pelo menos 3 colunas.');
    }
    for (let r = 0; r < grid.length; r++) {
      if (!Array.isArray(grid[r]) || grid[r].length !== cols) {
        throw new Error('A imagem deve ser uma grade retangular completa.');
      }
      for (let c = 0; c < cols; c++) {
        if (!Number.isFinite(Number(grid[r][c]))) {
          throw new Error(`Pixel inválido na posição (${r}, ${c}).`);
        }
      }
    }
    return { rows: grid.length, cols };
  }

  function flipKernel180(kernel) {
    const k = validateKernel(kernel);
    return [
      [k[2][2], k[2][1], k[2][0]],
      [k[1][2], k[1][1], k[1][0]],
      [k[0][2], k[0][1], k[0][0]],
    ];
  }

  function isKernelSymmetric180(kernel, tol) {
    const k = validateKernel(kernel);
    const f = flipKernel180(k);
    const eps = tol === undefined ? 1e-12 : tol;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (Math.abs(k[r][c] - f[r][c]) > eps) return false;
      }
    }
    return true;
  }

  function generateSyntheticSpiral(options) {
    const opts = options || {};
    const size = opts.size !== undefined ? opts.size : 25;
    const arms = opts.arms !== undefined ? opts.arms : 2;
    const pitch = opts.pitch !== undefined ? opts.pitch : 0.36;
    const barStrength = opts.barStrength !== undefined ? opts.barStrength : 0;
    const noise = opts.noise !== undefined ? opts.noise : 0.03;
    const seed = opts.seed !== undefined ? opts.seed : 42;
    if (!Number.isInteger(size) || size < 5) {
      throw new Error('O tamanho da espiral sintética deve ser inteiro >= 5.');
    }

    const rng = mulberry32(seed);
    const center = (size - 1) / 2;
    const maxR = Math.max(1, center * 0.92);
    const grid = [];
    let minV = Infinity;
    let maxV = -Infinity;

    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) {
        const x = c - center;
        const y = r - center;
        const rad = Math.hypot(x, y) / maxR;
        const theta = Math.atan2(y, x);

        const bulge = Math.exp(-(rad * rad) / 0.045) * 0.95;
        const disk = Math.exp(-rad / 0.42) * 0.35;
        const phase = arms * (theta - (Math.log(rad + 0.08) / Math.max(0.08, pitch)));
        const armProfile = 0.5 + 0.5 * Math.cos(phase);
        const spiral = Math.pow(armProfile, 2.6) * Math.exp(-rad / 0.62) * (1 - Math.exp(-rad * 5.0)) * 0.85;

        let bar = 0;
        if (barStrength > 0) {
          const rot = theta - 0.35;
          const bx = rad * Math.cos(rot);
          const by = rad * Math.sin(rot);
          bar = barStrength * Math.exp(-(bx * bx) / 0.14 - (by * by) / 0.008) * 0.7;
        }

        const raw = bulge + disk + spiral + bar + (rng() - 0.5) * 2 * noise;
        const val = Math.max(0, raw);
        row.push(val);
        if (val < minV) minV = val;
        if (val > maxV) maxV = val;
      }
      grid.push(row);
    }

    const span = Math.max(1e-9, maxV - minV);
    return grid.map((row) => row.map((v) => (v - minV) / span));
  }

  function generateHandCheckGrid() {
    return [
      [1, 2, 0, 1, 3],
      [0, 3, 2, 4, 1],
      [2, 1, 5, 2, 0],
      [4, 0, 1, 3, 2],
      [1, 2, 3, 0, 1],
    ];
  }

  function computeWindowAt(image, kernel, row, col, options) {
    const { rows, cols } = validateImage(image);
    const k = validateKernel(kernel);
    const opts = options || {};
    const mode = opts.mode || 'crosscorr';
    const padding = opts.padding || 'zero';
    if (!['crosscorr', 'convolution'].includes(mode)) {
      throw new Error(`Modo inválido: "${mode}". Use "crosscorr" ou "convolution".`);
    }
    if (!['zero', 'valid'].includes(padding)) {
      throw new Error(`Padding inválido: "${padding}". Use "zero" ou "valid".`);
    }

    const effKernel = mode === 'convolution' ? flipKernel180(k) : k;
    const centerR = padding === 'valid' ? row + 1 : row;
    const centerC = padding === 'valid' ? col + 1 : col;
    if (centerR < 0 || centerR >= rows || centerC < 0 || centerC >= cols) {
      throw new Error(`Posição de janela (${row}, ${col}) fora dos limites válidos.`);
    }
    if (padding === 'valid' && (centerR === 0 || centerR === rows - 1 || centerC === 0 || centerC === cols - 1)) {
      throw new Error(`Posição (${row}, ${col}) fora do modo valid.`);
    }

    const patch = [];
    const products = [];
    let sum = 0;

    for (let kr = 0; kr < 3; kr++) {
      const pRow = [];
      const prRow = [];
      for (let kc = 0; kc < 3; kc++) {
        const ir = centerR + kr - 1;
        const ic = centerC + kc - 1;
        const px = ir >= 0 && ir < rows && ic >= 0 && ic < cols ? Number(image[ir][ic]) : 0;
        const wt = effKernel[kr][kc];
        const prod = px * wt;
        pRow.push(px);
        prRow.push(prod);
        sum += prod;
      }
      patch.push(pRow);
      products.push(prRow);
    }

    return {
      row,
      col,
      centerR,
      centerC,
      patch,
      effectiveKernel: effKernel,
      products,
      sum,
      reluSum: Math.max(0, sum),
      mode,
    };
  }

  function applyRawFilter(image, kernel, mode, padding, relu) {
    const { rows, cols } = validateImage(image);
    const k = validateKernel(kernel);
    const effKernel = mode === 'convolution' ? flipKernel180(k) : k;
    const outRows = padding === 'valid' ? rows - 2 : rows;
    const outCols = padding === 'valid' ? cols - 2 : cols;
    const offset = padding === 'valid' ? 1 : 0;
    const map = Array.from({ length: outRows }, () => new Array(outCols).fill(0));
    let min = Infinity;
    let max = -Infinity;
    let sumAbs = 0;

    for (let r = 0; r < outRows; r++) {
      for (let c = 0; c < outCols; c++) {
        const cr = r + offset;
        const cc = c + offset;
        let acc = 0;
        for (let kr = 0; kr < 3; kr++) {
          for (let kc = 0; kc < 3; kc++) {
            const ir = cr + kr - 1;
            const ic = cc + kc - 1;
            if (ir >= 0 && ir < rows && ic >= 0 && ic < cols) {
              acc += Number(image[ir][ic]) * effKernel[kr][kc];
            }
          }
        }
        const val = relu ? Math.max(0, acc) : acc;
        map[r][c] = val;
        if (val < min) min = val;
        if (val > max) max = val;
        sumAbs += Math.abs(val);
      }
    }

    return {
      map,
      rows: outRows,
      cols: outCols,
      min,
      max,
      meanAbs: sumAbs / (outRows * outCols),
    };
  }

  function applyFilter2D(image, kernel, options) {
    const opts = options || {};
    const mode = opts.mode || 'crosscorr';
    const padding = opts.padding || 'zero';
    const relu = Boolean(opts.relu);
    if (!['crosscorr', 'convolution'].includes(mode)) {
      throw new Error(`Modo inválido: "${mode}".`);
    }
    if (!['zero', 'valid'].includes(padding)) {
      throw new Error(`Padding inválido: "${padding}".`);
    }

    const res = applyRawFilter(image, kernel, mode, padding, relu);
    const otherMode = mode === 'crosscorr' ? 'convolution' : 'crosscorr';
    const other = applyRawFilter(image, kernel, otherMode, padding, relu);
    let maxAbsDiffOtherMode = 0;
    for (let r = 0; r < res.rows; r++) {
      for (let c = 0; c < res.cols; c++) {
        const d = Math.abs(res.map[r][c] - other.map[r][c]);
        if (d > maxAbsDiffOtherMode) maxAbsDiffOtherMode = d;
      }
    }

    return {
      map: res.map,
      rows: res.rows,
      cols: res.cols,
      min: res.min,
      max: res.max,
      meanAbs: res.meanAbs,
      mode,
      padding,
      relu,
      isSymmetric: isKernelSymmetric180(kernel),
      maxAbsDiffOtherMode,
    };
  }

  function computeSobelMagnitude(image, options) {
    const gx = applyFilter2D(image, KERNELS.sobel_x.matrix, options);
    const gy = applyFilter2D(image, KERNELS.sobel_y.matrix, options);
    const map = Array.from({ length: gx.rows }, (_, r) =>
      Array.from({ length: gx.cols }, (_, c) => Math.hypot(gx.map[r][c], gy.map[r][c]))
    );
    return { map, rows: gx.rows, cols: gx.cols };
  }

  const api = {
    KERNELS,
    validateKernel,
    validateImage,
    flipKernel180,
    isKernelSymmetric180,
    generateSyntheticSpiral,
    generateHandCheckGrid,
    computeWindowAt,
    applyFilter2D,
    computeSobelMagnitude,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.D04Model = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
