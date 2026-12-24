import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import c07 from '../experiments/c/c07.js';

test('C07 · coincidência nos nós e equivalência entre Lagrange, Newton e Vandermonde na grade', () => {
  for (const targetId of ['sine', 'runge']) {
    const nodes = c07.sampleNodes(targetId, 6);
    const cmp = c07.compareInterpolants({ nodes, targetId, gridSize: 120 });
    assert.ok(cmp.maxNodeError < 1e-10, `erro nos nós=${cmp.maxNodeError}`);
    assert.ok(cmp.maxDiffLN < 1e-9, `dif L-N=${cmp.maxDiffLN}`);
    assert.ok(cmp.maxDiffLV < 1e-9, `dif L-V=${cmp.maxDiffLV}`);
  }
});

test('C07 · polinômio cúbico x³ − 2x com 4 nós é reproduzido exatamente na grade independente', () => {
  const nodes = c07.sampleNodes('cubic', 4);
  const cmp = c07.compareInterpolants({ nodes, targetId: 'cubic', gridSize: 120 });
  assert.ok(cmp.maxTargetError < 1e-10, `erro cúbico=${cmp.maxTargetError}`);
});

test('C07 · erros explícitos para nós duplicados, insuficientes ou não finitos', () => {
  assert.throws(() => c07.validateNodes([{ x: 0, y: 1 }]), /pelo menos 2 nós/);
  assert.throws(() => c07.validateNodes([{ x: 1, y: 2 }, { x: 1, y: 5 }]), /duplicada/);
  assert.throws(() => c07.validateNodes([{ x: 0, y: NaN }, { x: 1, y: 2 }]), /finitos/);
  assert.throws(() => c07.sampleNodes('bad', 4), /desconhecida/);
});

test('C07 · integração com c07.html', () => {
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(home.includes('href="experiments/c/c07.html"'));
  const html = readFileSync(new URL('../experiments/c/c07.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="c07\.js"><\/script>/);
  assert.match(html, /id="interpCanvas"/);
  assert.match(html, /id="basisCanvas"/);
  assert.match(html, /C04/);
});
