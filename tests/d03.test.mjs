import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import d03 from '../experiments/d/d03.js';

test('D03 · recibo fictício: troca de data passa no schema e falha no conteúdo (falha silenciosa)', () => {
  const ok = d03.evaluateExtraction('receipt', d03.DOCUMENTS.receipt.presets.correct.payload);
  assert.equal(ok.schemaValid, true);
  assert.equal(ok.exactMatch, true);
  assert.equal(ok.fieldAccuracy, 1);
  assert.equal(ok.silentFailure, false);

  const swapped = d03.evaluateExtraction('receipt', d03.DOCUMENTS.receipt.presets.date_swap.payload);
  assert.equal(swapped.schemaValid, true);
  assert.equal(swapped.exactMatch, false);
  assert.equal(swapped.silentFailure, true);
  assert.equal(swapped.correctFields, 3);
});

test('D03 · questão de física: esquecer fator 1/2 mantém JSON válido mas erra resultado', () => {
  const half = d03.evaluateExtraction('physics', d03.DOCUMENTS.physics.presets.missing_half.payload);
  assert.equal(half.schemaValid, true);
  assert.equal(half.exactMatch, false);
  assert.equal(half.silentFailure, true);
});

test('D03 · schema inválido e JSON malformado são rejeitados explicitamente', () => {
  const badSchema = d03.evaluateExtraction('receipt', d03.DOCUMENTS.receipt.presets.invalid_schema.payload);
  assert.equal(badSchema.schemaValid, false);
  assert.equal(badSchema.silentFailure, false);
  assert.ok(badSchema.schemaErrors.length >= 2);

  const badJson = d03.evaluateExtraction('physics', '{ "valor": ');
  assert.equal(badJson.schemaValid, false);
  assert.match(badJson.schemaErrors[0], /JSON inválido/);
});

test('D03 · avaliação de consistência entre 5 repetições separa schema, acordo e acerto', () => {
  const consReceipt = d03.evaluateConsistency('receipt');
  assert.equal(consReceipt.runsCount, 5);
  assert.equal(consReceipt.schemaPassRate, 1);
  assert.ok(consReceipt.contentPassRate < 1);
  assert.ok(consReceipt.silentFailureRate > 0);
  assert.ok(consReceipt.majorityAgreementRate >= 0.4);
});

test('D03 · integração com d03.html', () => {
  const html = readFileSync(new URL('../experiments/d/d03.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="d03\.js"><\/script>/);
  assert.match(html, /id="docLines"/);
  assert.match(html, /id="jsonInput"/);
  assert.match(html, /id="fieldBody"/);
  assert.match(html, /id="runsBody"/);
});
