(function (root) {
  'use strict';

  const C = {
    bg: '#040508',
    grid: 'rgba(156,196,255,0.09)',
    line: 'rgba(255,255,255,0.16)',
    ink: '#f5f1e8',
    muted: '#8f97a8',
    amber: '#e8b86d',
    blue: '#9cc4ff',
    teal: '#7fdcc9',
    coral: '#e07a5f',
  };

  const SIM_META = {
    e01: {
      title: 'Simulação · Cura do concreto e vazamento entre misturas',
      subtitle: 'Corpos de prova da mesma mistura curando de 3 a 365 dias entre treino e teste',
      caption: 'Observe como o split aleatório deixa réplicas da mesma mistura nos dois lados, enquanto validação por grupos isola cada traço no teste.',
    },
  };

  function readParams(code, doc) {
    return { random: !!doc?.getElementById('splitRandom')?.classList.contains('btn-primary') };
  }

  function lerp(a, b, f) { return a + (b - a) * f; }
  function tag(ctx, x, y, text, color, align) {
    ctx.font = '11px ui-monospace, Consolas, monospace';
    ctx.textAlign = align || 'left';
    ctx.fillStyle = color || C.muted;
    ctx.fillText(text, x, y);
  }

  function drawE01(ctx, w, h, t, p) {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    const isLeak = p.random;
    const midX = w * 0.50;
    const dayPhase = (t * 0.22) % 1;
    const day = Math.round(lerp(3, 365, dayPhase));

    // Train/Test partition boundary
    ctx.fillStyle = 'rgba(156,196,255,0.05)';
    ctx.fillRect(18, 34, midX - 24, h - 58);
    ctx.fillStyle = 'rgba(232,184,109,0.05)';
    ctx.fillRect(midX + 6, 34, w - midX - 24, h - 58);
    ctx.strokeStyle = isLeak ? C.coral : C.teal;
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(midX, 32);
    ctx.lineTo(midX, h - 24);
    ctx.stroke();
    ctx.setLineDash([]);

    tag(ctx, 26, 22, 'TREINO', C.blue, 'left');
    tag(ctx, w - 26, 22, 'TESTE', C.amber, 'right');

    // Concrete cylinders curing along dayPhase
    const mixes = 6;
    for (let m = 0; m < mixes; m++) {
      const y = 40 + m * (h - 75) / 6;
      const gain = 0.25 + 0.75 * Math.pow(dayPhase, 0.45);
      const cw = Math.min(36 + gain * 52, midX - 52);
      const onTestOnly = m >= 4;
      const lx = onTestOnly ? midX + 20 : 20;
      ctx.fillStyle = onTestOnly ? 'rgba(232,184,109,0.72)' : 'rgba(156,196,255,0.68)';
      ctx.fillRect(lx, y, cw, 16);
      tag(ctx, lx + 4, y + 12, `M${m + 1}`, '#08090d', 'left');

      // Replicate leaking across boundary in random split
      if (isLeak && m < 4) {
        const rx = midX + 20;
        ctx.strokeStyle = C.coral;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(lx + cw, y + 8);
        ctx.lineTo(rx, y + 8);
        ctx.stroke();
        ctx.fillStyle = C.coral;
        ctx.fillRect(rx, y, cw * 0.85, 16);
        tag(ctx, rx + 4, y + 12, `M${m + 1}*`, '#08090d', 'left');
      }
    }

    // Animated pulse dot along boundary
    const py = lerp(42, h - 32, (t * 0.5) % 1);
    ctx.fillStyle = isLeak ? C.coral : C.teal;
    ctx.beginPath();
    ctx.arc(midX, py, 4, 0, Math.PI * 2);
    ctx.fill();

    tag(ctx, midX, h - 8, `Cura: ${day} dias · ${isLeak ? 'Misturas repetidas' : 'Misturas separadas'}`, isLeak ? C.coral : C.teal, 'center');
    return `Idade simulada: ${day} d · modo: ${isLeak ? 'aleatório (réplicas cruzam a fronteira)' : 'validação por grupos (misturas separadas)'}`;
  }

  const DRAWERS = { e01: drawE01 };

  function drawFrame(code, ctx, w, h, t, params) {
    const fn = DRAWERS[code];
    if (!fn) return '';
    return fn(ctx, w, h, t || 0, params || readParams(code, null));
  }

  function mount(code) {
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
      const msg = drawFrame(code, sized.ctx, sized.w, sized.h, state.simT, readParams(code, document));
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
    for (const id of ['splitGroup', 'splitRandom']) document.getElementById(id)?.addEventListener('click', renderOnce);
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

  const api = { SIM_META, readParams, drawFrame, mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EngSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
