(function (root) {
  'use strict';

  const SURFACES = {
    hill: {
      id: 'hill',
      label: 'Colina elíptica · z = 10 − 0,5x² − 1,5y² + 0,4xy',
      z: (x, y) => 10 - 0.5 * x * x - 1.5 * y * y + 0.4 * x * y,
      grad: (x, y) => ({ gx: -x + 0.4 * y, gy: -3 * y + 0.4 * x }),
    },
    ridge: {
      id: 'ridge',
      label: 'Crista inclinada · z = 4 + 0,6x − 0,3y − 0,4x² − 1,2y²',
      z: (x, y) => 4 + 0.6 * x - 0.3 * y - 0.4 * x * x - 1.2 * y * y,
      grad: (x, y) => ({ gx: 0.6 - 0.8 * x, gy: -0.3 - 2.4 * y }),
    },
    saddle: {
      id: 'saddle',
      label: 'Sela quadrática · z = 5 + 0,6x² − 0,9y²',
      z: (x, y) => 5 + 0.6 * x * x - 0.9 * y * y,
      grad: (x, y) => ({ gx: 1.2 * x, gy: -1.8 * y }),
    },
  };

  function validateParams({ surfaceId, x0, y0, theta }) {
    const surface = SURFACES[surfaceId];
    if (!surface) {
      throw new RangeError(`Superfície desconhecida: "${surfaceId}".`);
    }
    if (typeof x0 !== 'number' || !Number.isFinite(x0) || typeof y0 !== 'number' || !Number.isFinite(y0)) {
      throw new TypeError('As coordenadas (x₀, y₀) devem ser números finitos.');
    }
    if (typeof theta !== 'number' || !Number.isFinite(theta)) {
      throw new TypeError('O ângulo de direção θ deve ser um número finito.');
    }
    return surface;
  }

  function evaluateDirectional({ surfaceId = 'hill', x0 = 1.2, y0 = 0.8, theta = 0 } = {}) {
    const surface = validateParams({ surfaceId, x0, y0, theta });
    const z0 = surface.z(x0, y0);
    const { gx, gy } = surface.grad(x0, y0);
    const norm = Math.hypot(gx, gy);
    const gradAngle = Math.atan2(gy, gx);

    const ux = Math.cos(theta);
    const uy = Math.sin(theta);
    const directionalAnalytic = gx * ux + gy * uy;

    const eps = 1e-6;
    const directionalFiniteDiff =
      (surface.z(x0 + eps * ux, y0 + eps * uy) - surface.z(x0 - eps * ux, y0 - eps * uy)) / (2 * eps);
    const diffError = Math.abs(directionalAnalytic - directionalFiniteDiff);
    const tangentAngle = gradAngle + Math.PI / 2;

    const profile = [];
    const steps = 80;
    for (let i = 0; i <= steps; i++) {
      const s = -2 + (4 * i) / steps;
      profile.push({ s, z: surface.z(x0 + s * ux, y0 + s * uy) });
    }

    return {
      surfaceId,
      x0,
      y0,
      theta,
      z0,
      grad: { gx, gy, norm, angle: gradAngle },
      u: { ux, uy },
      directionalAnalytic,
      directionalFiniteDiff,
      diffError,
      tangentAngle,
      profile,
    };
  }

  const api = {
    SURFACES,
    evaluateDirectional,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.C05 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
