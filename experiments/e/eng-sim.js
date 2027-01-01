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
    e04: {
      title: 'Chuva e escoamento urbano',
      subtitle: 'Impermeabilização e balanço hídrico',
      caption: 'A barra à direita indica a fração escoada da chuva.',
    },
    e01: {
      title: 'Simulação · Cura do concreto e vazamento entre misturas',
      subtitle: 'Corpos de prova da mesma mistura curando de 3 a 365 dias entre treino e teste',
      caption: 'Observe como o split aleatório deixa réplicas da mesma mistura nos dois lados, enquanto validação por grupos isola cada traço no teste.',
    },
  };

  function readParams(code, doc) {
    const scenario = doc?.getElementById('simCanvas')?.scenario;
    if (scenario) return scenario;
    if (code === 'e04') {
      const values = doc?.getElementById('simCanvas')?.dataset || {};
      return {
        imp: Number(values.imp || 0), rain: Number(values.rain || 0),
        dur: Number(values.dur || 0), runoffCoeff: Number(values.runoff || 0),
        infiltration: Number(values.infiltration || 0),
      };
    }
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

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function drawE04(ctx, w, h, t, p) {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    const groundY = h * 0.62;
    const impFrac = clamp(p.imp / 100, 0, 1);
    const canalX = w * 0.78;
    const impEnd = lerp(24, canalX - 20, impFrac);

    // Impervious asphalt vs permeable soil cross-section
    ctx.fillStyle = 'rgba(232,184,109,0.28)';
    ctx.fillRect(24, groundY, Math.max(0, impEnd - 24), 16);
    ctx.fillStyle = 'rgba(156,196,255,0.16)';
    ctx.fillRect(impEnd, groundY, Math.max(0, canalX - 20 - impEnd), 54);
    ctx.fillStyle = 'rgba(127,220,201,0.18)';
    ctx.fillRect(canalX - 20, groundY + 10, w - canalX + 2, h - groundY - 26);

    // Bar height represents the runoff fraction, not hydraulic depth.
    const level = clamp(p.runoffCoeff, 0, 1);
    const waterH = level * (h - groundY - 22);
    ctx.fillStyle = 'rgba(232,184,109,0.52)';
    ctx.fillRect(canalX - 18, h - 18 - waterH, w - canalX - 2, waterH);

    // Falling raindrops
    const nDrops = Math.round(18 + p.rain * 0.25);
    for (let i = 0; i < nDrops; i++) {
      const x = 32 + ((i * 61) % 1000) / 1000 * (canalX - 60);
      const y = ((t * (110 + p.rain * 0.6) + i * 37) % (groundY - 10)) + 10;
      ctx.strokeStyle = 'rgba(156,196,255,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2, y + 10);
      ctx.stroke();
    }

    // Surface runoff pulses on impervious fraction vs infiltration on soil
    for (let i = 0; i < 12; i++) {
      const ph = (t * (0.45 + impFrac * 0.7) + i * 0.21) % 1;
      if (level > 0) {
        const rx = lerp(30, canalX - 16, ph);
        ctx.fillStyle = C.amber;
        ctx.beginPath();
        ctx.arc(rx, groundY - 4, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      if (impFrac < 0.95 && p.infiltration > 0) {
        const ix = lerp(impEnd + 10, canalX - 30, (i / 12));
        const iy = groundY + 4 + ((t * 28 + i * 11) % 44);
        ctx.fillStyle = C.blue;
        ctx.beginPath();
        ctx.arc(ix, iy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    tag(ctx, 16, 22, p.rain + ' mm / ' + p.dur + ' min', C.blue, 'left');
    tag(ctx, w - 16, 22, 'Q/P = ' + (100 * level).toFixed(1) + '%', C.amber, 'right');
    tag(ctx, 24, groundY - 14, 'Impermeável: ' + p.imp + '%', C.amber, 'left');
    tag(ctx, 24, h - 8, 'Permeável: ' + (100 - p.imp) + '%', C.blue, 'left');
    return 'Impermeabilização ' + p.imp + '% · Escoamento ' + (100 * level).toFixed(1).replace('.', ',') + '% da chuva';
  }

  function drawE06(ctx, w, h, t, p) {
    if (!p.bdiActual) return '';
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    const pct = (100 * p.bdiActual.rate).toFixed(2).replace('.', ',') + '%';
    tag(ctx, 14, 22, 'BDI ' + pct + ' · valores em R$ mil', C.amber);
    const max = Math.max(p.pv0, p.pv1, 1);
    const rows = [['CD base', p.cd0], ['CD atual', p.cd1], ['PV base', p.pv0], ['PV atual', p.pv1]];
    rows.forEach(([label, value], i) => {
      const y = 36 + (i + 0.5) * (h - 46) / rows.length;
      const length = (w - 160) * value / max;
      const color = i % 2 === 0 ? C.muted : i === 1 ? C.blue : C.amber;
      tag(ctx, 10, y + 4, label, C.ink);
      ctx.fillStyle = color;
      ctx.fillRect(76, y - 7, length, 14);
      if (i % 2) {
        ctx.fillStyle = C.ink;
        ctx.fillRect(76 + length * ((t / 3) % 1), y - 7, 2, 14);
      }
      tag(ctx, w - 10, y + 4, (value / 1000).toFixed(1).replace('.', ','), color, 'right');
    });
    return 'BDI ' + pct + ' · Preço de venda ' + p.pv1.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
  }

  function drawE07(ctx, w, h, t, p) {
    if (!p.tasks) return '';
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    const end = Math.max(p.at, p.actualDuration, p.baseDuration);
    const x = week => 36 + (w - 54) * week / end;
    tag(ctx, 12, 18, 'Base / cenário · semana ' + p.at, C.ink);
    const now = (t * 1.5) % end;
    p.tasks.forEach((task, i) => {
      const y = 30 + (i + 0.5) * (h - 55) / p.tasks.length;
      tag(ctx, 8, y + 3, task.id, C.ink);
      ctx.fillStyle = C.muted;
      ctx.fillRect(x(task.baseES), y - 8, x(task.baseEF) - x(task.baseES), 5);
      ctx.fillStyle = task.actualEF > task.baseEF ? C.coral : C.blue;
      ctx.fillRect(x(task.actualES), y, x(task.actualEF) - x(task.actualES), 7);
    });
    ctx.fillStyle = C.amber;
    ctx.fillRect(x(p.at), 25, 2, h - 50);
    ctx.fillStyle = C.ink;
    ctx.fillRect(x(now), 25, 1, h - 50);
    for (let week = 0; week <= end; week += 4) tag(ctx, x(week), h - 7, String(week), C.muted, 'center');
    return 'Prazo ' + p.actualDuration.toFixed(1).replace('.', ',') + ' sem. · SPI temporal ' + p.metrics.spiTime.toFixed(3).replace('.', ',');
  }

  const DRAWERS = { e07: drawE07, e06: drawE06, e01: drawE01, e04: drawE04 };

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
    canvas.addEventListener('scenariochange', renderOnce);
    if (code === 'e04') canvas.addEventListener('runoffchange', renderOnce);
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
