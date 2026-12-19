(function (root) {
  'use strict';

  // Fixed synthetic dataset (12 points around y ≈ 2.2 + 1.45 x)
  const BASE_POINTS = [
    { x: 0.5, y: 2.75 },
    { x: 1.0, y: 3.90 },
    { x: 1.5, y: 4.15 },
    { x: 2.0, y: 5.30 },
    { x: 2.5, y: 5.65 },
    { x: 3.0, y: 6.80 },
    { x: 3.5, y: 7.10 },
    { x: 4.0, y: 8.20 },
    { x: 4.5, y: 8.55 },
    { x: 5.0, y: 9.75 },
    { x: 5.5, y: 10.05 },
    { x: 6.0, y: 11.10 },
  ];

  function scalePoints(scaleX = 1) {
    if (typeof scaleX !== 'number' || !Number.isFinite(scaleX) || scaleX <= 0) {
      throw new RangeError('A escala da variável x deve ser um número finito > 0.');
    }
    return BASE_POINTS.map((p) => ({ x: p.x * scaleX, y: p.y }));
  }

  function mseLoss(points, b, w) {
    let sum = 0;
    for (let i = 0; i < points.length; i++) {
      const r = b + w * points[i].x - points[i].y;
      sum += r * r;
    }
    return sum / points.length;
  }

  function analyticGradient(points, b, w) {
    let db = 0;
    let dw = 0;
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const r = b + w * points[i].x - points[i].y;
      db += r;
      dw += r * points[i].x;
    }
    return { db: (2 * db) / n, dw: (2 * dw) / n };
  }

  function finiteDiffGradient(points, b, w, eps = 1e-6) {
    const db = (mseLoss(points, b + eps, w) - mseLoss(points, b - eps, w)) / (2 * eps);
    const dw = (mseLoss(points, b, w + eps) - mseLoss(points, b, w - eps)) / (2 * eps);
    return { db, dw };
  }

  function ordinaryLeastSquares(points) {
    const n = points.length;
    let mx = 0;
    let my = 0;
    for (let i = 0; i < n; i++) {
      mx += points[i].x;
      my += points[i].y;
    }
    mx /= n;
    my /= n;

    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      const dx = points[i].x - mx;
      num += dx * (points[i].y - my);
      den += dx * dx;
    }
    if (den === 0) {
      throw new RangeError('Variância nula em x: mínimos quadrados indefinido.');
    }
    const w = num / den;
    const b = my - w * mx;
    return { b, w, loss: mseLoss(points, b, w) };
  }

  function hessianStats(points) {
    const n = points.length;
    let m1 = 0;
    let m2 = 0;
    for (let i = 0; i < n; i++) {
      m1 += points[i].x;
      m2 += points[i].x * points[i].x;
    }
    m1 /= n;
    m2 /= n;
    // H = 2 * [[1, m1], [m1, m2]]
    const traceHalf = 1 + m2;
    const disc = Math.sqrt((1 - m2) * (1 - m2) + 4 * m1 * m1);
    const lambdaMax = traceHalf + disc;
    const lambdaMin = traceHalf - disc;
    return {
      lambdaMax,
      lambdaMin,
      alphaMax: 2 / lambdaMax,
      conditionNumber: lambdaMax / Math.max(lambdaMin, 1e-15),
    };
  }

  function validateParams({ scaleX, lr, steps, b0, w0 }) {
    if (typeof scaleX !== 'number' || !Number.isFinite(scaleX) || scaleX <= 0) {
      throw new RangeError('A escala de x deve ser um número finito > 0.');
    }
    if (typeof lr !== 'number' || !Number.isFinite(lr) || lr <= 0) {
      throw new RangeError('A taxa de aprendizado (passo) deve ser um número finito > 0.');
    }
    if (typeof steps !== 'number' || !Number.isInteger(steps) || steps < 1 || steps > 2000) {
      throw new RangeError('O número de iterações deve ser um inteiro entre 1 e 2000.');
    }
    if (typeof b0 !== 'number' || !Number.isFinite(b0) || typeof w0 !== 'number' || !Number.isFinite(w0)) {
      throw new TypeError('Os valores iniciais b₀ e w₀ devem ser números finitos.');
    }
  }

  function runGradientDescent({ scaleX = 1, lr = 0.04, steps = 40, b0 = 0, w0 = 0 } = {}) {
    validateParams({ scaleX, lr, steps, b0, w0 });
    const points = scalePoints(scaleX);
    const ols = ordinaryLeastSquares(points);
    const hessian = hessianStats(points);

    let b = b0;
    let w = w0;
    const trajectory = [];
    let status = 'running';

    for (let iter = 0; iter <= steps; iter++) {
      const loss = mseLoss(points, b, w);
      const grad = analyticGradient(points, b, w);
      const gradNorm = Math.hypot(grad.db, grad.dw);
      const diverged = !Number.isFinite(loss) || loss > 1e10 || !Number.isFinite(gradNorm);
      trajectory.push({ iter, b, w, loss, gradNorm, diverged });

      if (diverged) {
        status = 'diverged';
        break;
      }
      if (gradNorm < 1e-7) {
        status = 'converged';
        break;
      }
      if (iter === steps) {
        status = lr >= hessian.alphaMax ? 'oscillating_or_diverging' : 'converging';
        break;
      }
      b -= lr * grad.db;
      w -= lr * grad.dw;
    }

    return {
      points,
      ols,
      hessian,
      trajectory,
      status,
      lr,
      scaleX,
    };
  }

  const api = {
    BASE_POINTS,
    scalePoints,
    mseLoss,
    analyticGradient,
    finiteDiffGradient,
    ordinaryLeastSquares,
    hessianStats,
    runGradientDescent,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.C02 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
