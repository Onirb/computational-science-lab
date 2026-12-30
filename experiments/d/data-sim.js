(function (root) {
  'use strict';

  const C = {
    bg: '#040508',
    grid: 'rgba(156,196,255,0.09)',
    ink: '#f5f1e8',
    muted: '#8f97a8',
    amber: '#e8b86d',
    blue: '#9cc4ff',
    teal: '#7fdcc9',
    coral: '#e07a5f',
  };

  const SIM_META = {
    d10: {
      title: 'Simulação · Varredura fotométrica de brilho e vazamento de alvo',
      subtitle: 'Galáxias cruzam o corte r_cut separando regime brilhante de objetos fracos',
      caption: 'Ative o vazamento de alvo ou os outliers QSO para assistir ao erro aparente encolher ou explodir nas faixas fracas.',
    },
  };

  function readNum(doc, id, fb) {
    if (!doc) return fb;
    const el = doc.getElementById(id);
    if (!el) return fb;
    const v = parseFloat(el.value);
    return Number.isFinite(v) ? v : fb;
  }

  function readBool(doc, id, fb) {
    if (!doc) return fb;
    const el = doc.getElementById(id);
    return el ? !!el.checked : fb;
  }

  function readStr(doc, id, fb) {
    if (!doc) return fb;
    const el = doc.getElementById(id);
    return el && el.value ? String(el.value) : fb;
  }

  function readParams(code, doc) {
    if (code === 'd10') {
      return {
        split: readStr(doc, 'splitSelect', 'faint'),
        rCut: readNum(doc, 'rcutInput', 19.5),
        sentinels: readBool(doc, 'chkSentinels', true),
        dedup: readBool(doc, 'chkDedup', true),
        qso: readBool(doc, 'chkQso', false),
        leak: readBool(doc, 'chkLeak', false),
      };
    }
    return {};
  }

  const SOURCES = Array.from({ length: 78 }, (_, i) => ({
    r: 17.5 + ((i * 37) % 100) / 100 * 3.8,
    z: 0.08 + ((i * 53) % 100) / 100 * 0.72,
    sign: i % 2 === 0 ? 1 : -1,
    isSentinel: i % 19 === 0,
    isQso: i % 11 === 0,
    isDup: i % 17 === 0,
  }));

  function drawFrame(code, ctx, w, h, t, params) {
    if (code !== 'd10') return '';
    const p = params || readParams('d10', null);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);

    const pad = { l: 48, r: 24, t: 30, b: 32 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    const rToX = (r) => pad.l + ((r - 17.4) / 4.0) * pw;
    const eToY = (e) => pad.t + ph / 2 - (e / 0.35) * (ph * 0.44);

    // Reference axis & shaded faint region
    const cutX = rToX(Math.max(18.0, Math.min(20.5, p.rCut)));
    ctx.fillStyle = 'rgba(224,122,95,0.08)';
    ctx.fillRect(cutX, pad.t, w - pad.r - cutX, ph);
    ctx.strokeStyle = C.amber;
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cutX, pad.t);
    ctx.lineTo(cutX, h - pad.b);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = C.grid;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t + ph / 2);
    ctx.lineTo(w - pad.r, pad.t + ph / 2);
    ctx.stroke();

    // Sweeping scan beam
    const scanR = 17.5 + ((t * 0.55) % 3.8);
    const scanX = rToX(scanR);
    ctx.strokeStyle = 'rgba(156,196,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(scanX, pad.t);
    ctx.lineTo(scanX, h - pad.b);
    ctx.stroke();

    let countBad = 0;
    for (let i = 0; i < SOURCES.length; i++) {
      const s = SOURCES[i];
      if (p.sentinels && s.isSentinel) continue;
      if (p.dedup && s.isDup) continue;
      const faint = s.r > p.rCut;
      const magBoost = faint ? Math.pow((s.r - p.rCut) / 1.4, 1.3) * 0.14 : 0.025;
      let err = s.sign * (0.015 + magBoost * (((i * 23) % 10) / 10 + 0.35));
      if (p.leak) err *= 0.14;
      if (s.isQso && p.qso) err = s.sign * 0.30;
      if (s.isSentinel && !p.sentinels) err = s.sign * 0.32;
      if (Math.abs(err) > 0.12) countBad++;

      const px = rToX(s.r);
      const py = eToY(Math.max(-0.33, Math.min(0.33, err)));
      const lit = Math.abs(s.r - scanR) < 0.25;
      ctx.globalAlpha = lit ? 1 : 0.72;
      ctx.fillStyle = p.leak ? C.teal : (s.isSentinel && !p.sentinels) || (s.isQso && p.qso) ? C.coral : faint ? C.amber : C.blue;
      ctx.beginPath();
      ctx.arc(px, py, lit ? 5.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.font = '11px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = C.blue;
    ctx.fillText('Brilhantes (r ≤ r_cut)', pad.l, 18);
    ctx.fillStyle = C.amber;
    ctx.textAlign = 'right';
    ctx.fillText(`Fracas (r > ${p.rCut.toFixed(1)})`, w - pad.r, 18);
    ctx.textAlign = 'center';
    ctx.fillStyle = C.muted;
    ctx.fillText(`Magnitude r (varredura em r = ${scanR.toFixed(2)})`, pad.l + pw / 2, h - 10);

    return p.leak
      ? `ALERTA: vazamento de alvo ATIVO — erro artificialmente colapsado!`
      : `Divisão: ${p.split} · r_cut=${p.rCut.toFixed(1)} · outliers ativos (|Δz|>0,12): ${countBad}`;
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
  else root.DataSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
