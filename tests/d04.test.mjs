import { test } from 'node:test';
import assert from 'node:assert/strict';
import D04 from '../experiments/d/d04.js';

test('D04 confere manualmente uma janela 3×3 em correlação cruzada e convolução', () => {
  const grid = D04.generateHandCheckGrid();
  const k = D04.KERNELS.sobel_x.matrix;
  // Centro em (2,2): patch = [[3,2,4],[1,5,2],[0,1,3]]
  // Correlação com Sobel X [[-1,0,1],[-2,0,2],[-1,0,1]]:
  // (-3 + 4) + (-2 + 4) + (0 + 3) = 1 + 2 + 3 = 6
  const cc = D04.computeWindowAt(grid, k, 2, 2, { mode: 'crosscorr', padding: 'zero' });
  assert.equal(cc.sum, 6);

  // Convolução inverte 180° -> sinal oposto (-6)
  const cv = D04.computeWindowAt(grid, k, 2, 2, { mode: 'convolution', padding: 'zero' });
  assert.equal(cv.sum, -6);
});

test('D04 identidade preserva imagem e box blur preserva região constante', () => {
  const spiral = D04.generateSyntheticSpiral({ size: 15, seed: 10 });
  const idRes = D04.applyFilter2D(spiral, D04.KERNELS.identity.matrix, { padding: 'zero' });
  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      assert.ok(Math.abs(idRes.map[r][c] - spiral[r][c]) < 1e-12);
    }
  }

  const constImg = Array.from({ length: 6 }, () => new Array(6).fill(4.5));
  const blur = D04.applyFilter2D(constImg, D04.KERNELS.box_blur.matrix, { padding: 'valid' });
  assert.equal(blur.rows, 4);
  assert.equal(blur.cols, 4);
  for (const row of blur.map) {
    for (const v of row) assert.ok(Math.abs(v - 4.5) < 1e-12);
  }
});

test('D04 garante igualdade corr == conv em núcleos simétricos e diferença nos assimétricos', () => {
  const spiral = D04.generateSyntheticSpiral({ size: 17, seed: 42 });
  for (const id of ['identity', 'box_blur', 'gaussian', 'laplacian', 'sharpen']) {
    const out = D04.applyFilter2D(spiral, D04.KERNELS[id].matrix);
    assert.equal(out.isSymmetric, true, `${id} deve ser simétrico`);
    assert.ok(out.maxAbsDiffOtherMode < 1e-12, `${id} não deve diferir entre corr e conv`);
  }

  const sx = D04.applyFilter2D(spiral, D04.KERNELS.sobel_x.matrix, { mode: 'crosscorr' });
  const sxConv = D04.applyFilter2D(spiral, D04.KERNELS.sobel_x.matrix, { mode: 'convolution' });
  assert.equal(sx.isSymmetric, false);
  for (let r = 0; r < sx.rows; r++) {
    for (let c = 0; c < sx.cols; c++) {
      assert.ok(Math.abs(sx.map[r][c] + sxConv.map[r][c]) < 1e-12, 'Sobel X deve inverter exatamente o sinal');
    }
  }

  const emb = D04.applyFilter2D(spiral, D04.KERNELS.emboss.matrix);
  assert.ok(emb.maxAbsDiffOtherMode > 0.1, 'Emboss deve diferir entre corr e conv');
});

test('D04 valida ReLU, dimensões zero/valid e erros explícitos', () => {
  const grid = D04.generateHandCheckGrid();
  const reluRes = D04.applyFilter2D(grid, D04.KERNELS.laplacian.matrix, { padding: 'valid', relu: true });
  assert.equal(reluRes.rows, 3);
  assert.equal(reluRes.cols, 3);
  assert.ok(reluRes.min >= 0);

  assert.throws(() => D04.validateKernel([[1, 2], [3, 4]]));
  assert.throws(() => D04.validateKernel([[1, 2, 3], [4, NaN, 6], [7, 8, 9]]));
  assert.throws(() => D04.applyFilter2D([[1, 2], [3, 4]], D04.KERNELS.identity.matrix));
});
