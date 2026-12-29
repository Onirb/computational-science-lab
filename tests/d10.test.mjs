import { test } from 'node:test';
import assert from 'node:assert/strict';
import D10 from '../experiments/d/d10.js';

test('D10 remove sentinelas -9999, duplicatas e QSOs; sentinelas sem limpeza degradam Ridge', () => {
  const raw = D10.generatePhotometricCatalog({ n: 500, sentinelFrac: 0.05, duplicateCount: 15, qsoContamFrac: 0.1, seed: 2026 });
  const san = D10.sanitizeCatalog(raw, { removeSentinels: true, deduplicate: true, galaxiesOnly: true });
  assert.ok(san.removedSentinels > 0);
  assert.equal(san.removedDuplicates, 15);
  assert.ok(san.removedNonGalaxy > 0);
  const ids = new Set(san.clean.map((r) => r.objid));
  assert.equal(ids.size, san.clean.length, 'nenhum objid duplicado após saneamento');

  const splitClean = D10.splitCatalog(san.clean, { mode: 'random', seed: 42 });
  const predClean = D10.fitAndPredictAll(splitClean.train, splitClean.test);
  const corruptTest = splitClean.test.map((r, i) => (i < 10 ? { ...r, ug: -9999.0 } : r));
  const predCorrupt = D10.fitAndPredictAll(splitClean.train, corruptTest);
  const errClean = Math.abs(predClean.preds.ridge[0] - splitClean.test[0].z);
  const errCorrupt = Math.abs(predCorrupt.preds.ridge[0] - corruptTest[0].z);
  assert.ok(errCorrupt > errClean + 10, `sentinela -9999.0 sem filtragem deve explodir predição Ridge (${errCorrupt} vs ${errClean})`);
});

test('D10 separa faint_holdout sem vazamento e rejeita corte extremo', () => {
  const san = D10.sanitizeCatalog(D10.generatePhotometricCatalog({ n: 600, seed: 2026 }));
  const sp = D10.splitCatalog(san.clean, { mode: 'faint_holdout', rCut: 19.5 });
  assert.ok(sp.train.every((r) => r.r <= 19.5));
  assert.ok(sp.test.every((r) => r.r > 19.5));
  const trIds = new Set(sp.train.map((r) => r.objid));
  assert.ok(sp.test.every((r) => !trIds.has(r.objid)));

  assert.throws(() => D10.splitCatalog(san.clean, { mode: 'faint_holdout', rCut: 25.0 }));
  assert.throws(() => D10.splitCatalog(san.clean, { mode: 'faint_holdout', rCut: 14.0 }));
});

test('D10 expõe degradação sob covariate shift e reconcilia contagens nas 4 faixas', () => {
  const san = D10.sanitizeCatalog(D10.generatePhotometricCatalog({ n: 800, seed: 2026 }));
  const spRand = D10.splitCatalog(san.clean, { mode: 'random', seed: 42 });
  const spFaint = D10.splitCatalog(san.clean, { mode: 'faint_holdout', rCut: 19.5 });

  const prRand = D10.fitAndPredictAll(spRand.train, spRand.test);
  const prFaint = D10.fitAndPredictAll(spFaint.train, spFaint.test);

  const evRandKnn = D10.evaluateByBins(spRand.test, prRand.preds.knn);
  const evRandConst = D10.evaluateByBins(spRand.test, prRand.preds.constant);
  const evFaintKnn = D10.evaluateByBins(spFaint.test, prFaint.preds.knn);

  assert.ok(evRandKnn.overall.maeMedian < evRandConst.overall.maeMedian, 'k-NN supera baseline constante no teste aleatório');
  assert.ok(evFaintKnn.overall.maeMedian > evRandKnn.overall.maeMedian * 1.4, 'k-NN degrada no regime fraco reservado');

  const binSum = evRandKnn.bins.reduce((s, b) => s + b.count, 0);
  assert.equal(binSum, spRand.test.length, 'soma das 4 faixas deve igualar test.length');
});

test('D10 demonstra colapso artificial do erro quando coluna-alvo vaza', () => {
  const san = D10.sanitizeCatalog(D10.generatePhotometricCatalog({ n: 400, seed: 2026 }));
  const sp = D10.splitCatalog(san.clean, { mode: 'faint_holdout', rCut: 19.5 });
  const cleanRes = D10.fitAndPredictAll(sp.train, sp.test, { leakTargetColumn: false });
  const leakRes = D10.fitAndPredictAll(sp.train, sp.test, { leakTargetColumn: true });

  const cleanMae = D10.evaluateByBins(sp.test, cleanRes.preds.ridge).overall.maeMedian;
  const leakMae = D10.evaluateByBins(sp.test, leakRes.preds.ridge).overall.maeMedian;
  assert.ok(leakMae < 1e-3 && leakMae < cleanMae * 0.05, 'vazamento de z derruba erro artificialmente');
});
