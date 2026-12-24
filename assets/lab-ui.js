(function (root) {
  'use strict';

  function fmt(v, d = 4, fallback = '—') {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      return fallback;
    }
    return v.toLocaleString('pt-BR', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  }

  function showError(el, msg) {
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.hidden = false;
    } else {
      el.textContent = '';
      el.hidden = true;
    }
  }

  function sizeCanvas(canvas) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function drawArrow(ctx, x1, y1, x2, y2, color) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (Math.hypot(dx, dy) < 2) return;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const ang = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 8 * Math.cos(ang - 0.4), y2 - 8 * Math.sin(ang - 0.4));
    ctx.lineTo(x2 - 8 * Math.cos(ang + 0.4), y2 - 8 * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();
  }

  if (typeof document !== 'undefined' && document.head && !document.querySelector('link[rel="icon"]')) {
    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.type = 'image/svg+xml';
    icon.href =
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23050508'/%3E%3Cellipse cx='16' cy='16' rx='11' ry='4.5' fill='none' stroke='%239cc4ff' stroke-width='1.5' transform='rotate(-26 16 16)'/%3E%3Cpath d='M16 7l2 6.5L24.5 16 18 18.5 16 25l-2-6.5L7.5 16 14 13.5z' fill='%23e8b86d'/%3E%3C/svg%3E";
    document.head.appendChild(icon);
  }

  const api = { fmt, showError, sizeCanvas, drawArrow };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.LabUI = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
