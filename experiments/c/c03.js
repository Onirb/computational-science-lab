(function (root) {
  'use strict';

  const PATHS = {
    circle: {
      id: 'circle',
      label: 'x(t) = cos(t), y(t) = sen(t)',
      x: (t) => Math.cos(t),
      y: (t) => Math.sin(t),
      dxdt: (t) => -Math.sin(t),
      dydt: (t) => Math.cos(t),
    },
    lissajous: {
      id: 'lissajous',
      label: 'x(t) = cos(t), y(t) = sen(2t)',
      x: (t) => Math.cos(t),
      y: (t) => Math.sin(2 * t),
      dxdt: (t) => -Math.sin(t),
      dydt: (t) => 2 * Math.cos(2 * t),
    },
  };

  function validateParams({ mode = 'circle', t = 0, wx = 1, wy = 1 }) {
    const path = PATHS[mode];
    if (!path) {
      throw new RangeError(`Trajetória desconhecida: "${mode}".`);
    }
    if (typeof t !== 'number' || !Number.isFinite(t)) {
      throw new TypeError('O parâmetro t deve ser um número finito.');
    }
    if (typeof wx !== 'number' || !Number.isFinite(wx)) {
      throw new TypeError('O peso wx deve ser um número finito.');
    }
    if (typeof wy !== 'number' || !Number.isFinite(wy)) {
      throw new TypeError('O peso wy deve ser um número finito.');
    }
    return path;
  }

  function loss(x, y, wx = 1, wy = 1) {
    return wx * x * x + wy * y * y;
  }

  function evaluateChainRule({ mode = 'circle', t = 0, wx = 1, wy = 1 } = {}) {
    const path = validateParams({ mode, t, wx, wy });
    const x = path.x(t);
    const y = path.y(t);
    const dxdt = path.dxdt(t);
    const dydt = path.dydt(t);

    const dLdx = 2 * wx * x;
    const dLdy = 2 * wy * y;

    const contribX = dLdx * dxdt;
    const contribY = dLdy * dydt;
    const total = contribX + contribY;
    const L = loss(x, y, wx, wy);

    const eps = 1e-6;
    const Lp = loss(path.x(t + eps), path.y(t + eps), wx, wy);
    const Lm = loss(path.x(t - eps), path.y(t - eps), wx, wy);
    const finiteDiffTotal = (Lp - Lm) / (2 * eps);

    return {
      mode,
      t,
      wx,
      wy,
      x,
      y,
      L,
      dxdt,
      dydt,
      dLdx,
      dLdy,
      contribX,
      contribY,
      total,
      finiteDiffTotal,
      diffError: Math.abs(total - finiteDiffTotal),
    };
  }

  const api = {
    PATHS,
    loss,
    evaluateChainRule,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.C03 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
