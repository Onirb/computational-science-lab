(function (root) {
  'use strict';

  const C = {
    bg: '#040508',
    grid: 'rgba(156,196,255,0.10)',
    ink: '#f5f1e8',
    muted: '#8f97a8',
    amber: '#e8b86d',
    blue: '#9cc4ff',
    teal: '#7fdcc9',
    coral: '#e07a5f',
  };

  const SIM_META = {
    c07: {
      title: 'Simulação · Polinômio interpolador e bases de Lagrange ao vivo',
      subtitle: 'Um ponto de prova percorre os nós e mostra a soma ponderada Σ y_i L_i(x)',
      caption: 'Aumente o número de nós sobre a função de Runge (1/(1+25x²)) para assistir às bordas oscilarem mesmo passando por todos os pontos.',
    },
  };

  function drawFrame(code, ctx, w, h, t, params) {
    if (code !== 'c07') return '';
    const { nodes, cmp, target } = params;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);

    const pad = { l: 42, r: 22, t: 28, b: 32 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    const { xMin, xMax } = cmp.domain;
    const xToPx = x => pad.l + (x - xMin) / (xMax - xMin) * pw;
    const values = [...nodes.map(n => n.y), ...cmp.grid.flatMap(g => [g.yL, g.yTrue])];
    const low = Math.min(0, ...values), high = Math.max(0, ...values);
    const margin = Math.max(0.05, (high - low) * 0.08);
    const yMin = low - margin, yMax = high + margin;
    const yToPx = y => pad.t + (yMax - y) / (yMax - yMin) * ph;
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const px = pad.l + i * pw / 4;
      ctx.beginPath();
      ctx.moveTo(px, pad.t);
      ctx.lineTo(px, h - pad.b);
      ctx.stroke();
    }
    function curve(key, color, dash) {
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      cmp.grid.forEach((g, i) => {
        const x = xToPx(g.x), y = yToPx(g[key]);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.stroke();
    }
    curve('yTrue', C.amber, [4, 4]);
    curve('yL', C.blue, []);
    const xProbe = xMin + (xMax - xMin) * (1 + Math.sin(t * 0.72)) / 2;
    const fProbe = target.eval(xProbe);
    const lProbe = {
      y: root.C07.lagrangeEval(nodes, xProbe),
      weights: nodes.map((_, j) => root.C07.lagrangeBasis(nodes, j, xProbe))
    };
    const maxErr = cmp.maxTargetError;
    const pxP = xToPx(xProbe);
    const pyTrue = yToPx(Math.max(yMin - 0.15, Math.min(yMax + 0.15, fProbe)));
    const pyPoly = yToPx(Math.max(yMin - 0.15, Math.min(yMax + 0.15, lProbe.y)));
    const errNow = Math.abs(lProbe.y - fProbe);

    // Highlight weighted contributions from nodes
    for (let i = 0; i < nodes.length; i++) {
      const wAbs = Math.min(1, Math.abs(lProbe.weights[i]));
      const nx = xToPx(nodes[i].x);
      const ny = yToPx(nodes[i].y);
      ctx.strokeStyle = lProbe.weights[i] >= 0 ? `rgba(127,220,201,${(0.18 + wAbs * 0.55).toFixed(2)})` : `rgba(224,122,95,${(0.18 + wAbs * 0.55).toFixed(2)})`;
      ctx.lineWidth = 1 + wAbs * 1.4;
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.lineTo(pxP, pyPoly);
      ctx.stroke();

      ctx.fillStyle = C.amber;
      ctx.beginPath();
      ctx.arc(nx, ny, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Error segment between true f(x) and P(x)
    ctx.strokeStyle = errNow > 0.12 ? C.coral : C.teal;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(pxP, pyTrue);
    ctx.lineTo(pxP, pyPoly);
    ctx.stroke();

    ctx.fillStyle = C.ink;
    ctx.beginPath();
    ctx.arc(pxP, pyPoly, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '11px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = C.blue;
    ctx.fillText(`— Polinômio grau ${nodes.length - 1}`, pad.l, 17);
    ctx.fillStyle = C.amber;
    ctx.fillText('-- f(x) real', pad.l + 150, 17);
    ctx.fillStyle = errNow > 0.12 ? C.coral : C.teal;
    ctx.textAlign = 'right';
    if (w > 520) ctx.fillText(`|P−f|=${errNow.toFixed(3)} · máx=${maxErr.toFixed(3)}`, w - pad.r, 17);

    ctx.fillStyle = C.muted;
    ctx.textAlign = 'center';
    ctx.fillText(`x = ${xProbe.toFixed(2)}`, Math.max(40, Math.min(w - 40, pxP)), h - 10);

    return `${nodes.length} nós (grau ${nodes.length - 1}) · erro local |P−f| = ${errNow.toFixed(3)} · erro máx. = ${maxErr.toFixed(3)}`;
  }

  function mount(code, getParams) {
    if (typeof document === 'undefined') return null;
    const canvas = document.getElementById('simCanvas');
    if (!canvas) return null;
    const btnPlay = document.getElementById('simPlay');
    const btnReset = document.getElementById('simReset');
    const speedSel = document.getElementById('simSpeed');
    const statusEl = document.getElementById('simStatus');
    const reduceMotion = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const state = { playing: !reduceMotion, simT: 0, speed: 1, visible: true, rafId: 0, lastTs: 0 };

    function renderOnce() {
      const sized = root.LabUI && root.LabUI.sizeCanvas
        ? root.LabUI.sizeCanvas(canvas)
        : { ctx: canvas.getContext('2d'), w: canvas.clientWidth || 640, h: canvas.clientHeight || 270 };
      const msg = drawFrame(code, sized.ctx, sized.w, sized.h, state.simT, getParams());
      if (statusEl && msg) statusEl.textContent = msg;
    }
    function syncBtn() { if (btnPlay) btnPlay.textContent = state.playing ? 'Pausar' : 'Animar'; }
    function tick(ts) {
      if (!state.playing || !state.visible || document.hidden) { state.rafId = 0; return; }
      if (!state.lastTs) state.lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - state.lastTs) / 1000));
      state.lastTs = ts;
      state.simT += dt * state.speed;
      renderOnce();
      state.rafId = requestAnimationFrame(tick);
    }
    function ensureLoop() {
      if (state.playing && state.visible && !document.hidden && !state.rafId) {
        state.lastTs = 0;
        state.rafId = requestAnimationFrame(tick);
      }
    }
    if (btnPlay) btnPlay.addEventListener('click', () => { state.playing = !state.playing; syncBtn(); if (state.playing) ensureLoop(); else renderOnce(); });
    if (btnReset) btnReset.addEventListener('click', () => { state.simT = 0; renderOnce(); });
    if (speedSel) speedSel.addEventListener('change', () => { const v = parseFloat(speedSel.value); state.speed = Number.isFinite(v) && v > 0 ? v : 1; });
    document.addEventListener('input', () => { if (!state.playing) renderOnce(); });
    document.addEventListener('change', () => { if (!state.playing) renderOnce(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) ensureLoop(); });
    window.addEventListener('resize', () => renderOnce());
    if (typeof IntersectionObserver !== 'undefined') {
      new IntersectionObserver((entries) => { state.visible = entries.some((e) => e.isIntersecting); if (state.visible) ensureLoop(); }, { threshold: 0.05 }).observe(canvas);
    }
    syncBtn();
    renderOnce();
    ensureLoop();
    return { renderOnce, state };
  }

  const api = { SIM_META, drawFrame, mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CalcSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
