(function (root) {
  'use strict';

  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  const DOCUMENTS = {
    receipt: {
      id: 'receipt',
      title: 'Recibo fictício · REC-2026-0419',
      lines: [
        { id: 'emitente', label: 'Emitente', text: 'RECIBO Nº 2026-0419 · Oficina Sintética Alfa Ltda (CNPJ fictício 00.000.000/0001-00).' },
        { id: 'pagador', label: 'Pagador', text: 'Recebemos de Laboratório Didático Beta o pagamento referente ao serviço de bancada.' },
        { id: 'data_emissao', label: 'Data emissão', text: 'Data de emissão da fatura: 2026-03-02 · Vencimento previsto: 2026-03-28.' },
        { id: 'data_pagamento', label: 'Data quitação', text: 'Quitação confirmada em 2026-03-14 via transferência bancária simulada.' },
        { id: 'subtotal', label: 'Subtotal', text: 'Subtotal dos serviços: R$ 420,00 · Acréscimo de taxa administrativa: R$ 30,00.' },
        { id: 'valor_total', label: 'Total pago', text: 'Valor líquido efetivamente pago: R$ 450,00 (BRL).' },
      ],
      schemaFields: [
        { key: 'emitente', label: 'Emitente', type: 'string' },
        { key: 'data_pagamento', label: 'Data de quitação', type: 'date' },
        { key: 'valor_total', label: 'Valor total', type: 'positive_number' },
        { key: 'moeda', label: 'Moeda', type: 'enum', values: ['BRL', 'USD', 'EUR'] },
      ],
      groundTruth: {
        emitente: 'Oficina Sintética Alfa',
        data_pagamento: '2026-03-14',
        valor_total: 450,
        moeda: 'BRL',
      },
      presets: {
        correct: {
          label: 'Saída correta',
          payload: {
            emitente: 'Oficina Sintética Alfa',
            data_pagamento: '2026-03-14',
            valor_total: 450,
            moeda: 'BRL',
          },
        },
        date_swap: {
          label: 'Trocar data (vencimento)',
          payload: {
            emitente: 'Oficina Sintética Alfa',
            data_pagamento: '2026-03-28',
            valor_total: 450,
            moeda: 'BRL',
          },
        },
        subtotal_bug: {
          label: 'Pegar subtotal (420)',
          payload: {
            emitente: 'Oficina Sintética Alfa',
            data_pagamento: '2026-03-14',
            valor_total: 420,
            moeda: 'BRL',
          },
        },
        invalid_schema: {
          label: 'Quebrar schema',
          payload: {
            emitente: 'Oficina Sintética Alfa',
            data_pagamento: '14/03/2026',
            valor_total: 'quatrocentos e cinquenta',
            moeda: 'REAL',
          },
        },
      },
      simulatedRuns: [
        { run: 1, payload: { emitente: 'Oficina Sintética Alfa', data_pagamento: '2026-03-14', valor_total: 450, moeda: 'BRL' } },
        { run: 2, payload: { emitente: 'Oficina Sintética Alfa', data_pagamento: '2026-03-28', valor_total: 450, moeda: 'BRL' } },
        { run: 3, payload: { emitente: 'Oficina Sintética Alfa', data_pagamento: '2026-03-28', valor_total: 450, moeda: 'BRL' } },
        { run: 4, payload: { emitente: 'Oficina Sintética Alfa', data_pagamento: '2026-03-14', valor_total: 420, moeda: 'BRL' } },
        { run: 5, payload: { emitente: 'Oficina Sintética Alfa', data_pagamento: '2026-03-14', valor_total: 450, moeda: 'BRL' } },
      ],
    },
    physics: {
      id: 'physics',
      title: 'Questão fictícia de Física · FIS-104',
      lines: [
        { id: 'enunciado', label: 'Enunciado', text: 'Questão FIS-104 (Mecânica clássica): um bloco de massa m = 4,0 kg desliza sobre plano horizontal sem atrito.' },
        { id: 'velocidade', label: 'Dados', text: 'No instante t₀, sua velocidade escalar é v = 5,0 m/s.' },
        { id: 'pergunta', label: 'Pedido', text: 'Calcule a energia cinética E_k do bloco em joules (J) usando E_k = (1/2) m v².' },
        { id: 'formula', label: 'Expressão', text: 'Fator 1/2 obrigatório: E_k = 0,5 × 4,0 × 5,0² = 50,0 J.' },
      ],
      schemaFields: [
        { key: 'grandeza', label: 'Grandeza', type: 'string' },
        { key: 'formula', label: 'Fórmula', type: 'string' },
        { key: 'valor', label: 'Valor numérico', type: 'positive_number' },
        { key: 'unidade', label: 'Unidade SI', type: 'enum', values: ['J', 'N', 'W', 'm/s'] },
      ],
      groundTruth: {
        grandeza: 'energia_cinetica',
        formula: '0.5*m*v^2',
        valor: 50,
        unidade: 'J',
      },
      presets: {
        correct: {
          label: 'Saída correta',
          payload: {
            grandeza: 'energia_cinetica',
            formula: '0.5*m*v^2',
            valor: 50,
            unidade: 'J',
          },
        },
        missing_half: {
          label: 'Esquecer fator 1/2 (100)',
          payload: {
            grandeza: 'energia_cinetica',
            formula: 'm*v^2',
            valor: 100,
            unidade: 'J',
          },
        },
        wrong_unit: {
          label: 'Trocar unidade (N)',
          payload: {
            grandeza: 'energia_cinetica',
            formula: '0.5*m*v^2',
            valor: 50,
            unidade: 'N',
          },
        },
        invalid_schema: {
          label: 'Quebrar schema',
          payload: {
            grandeza: '',
            formula: '0.5*m*v^2',
            valor: 'cinquenta',
            unidade: 'joule',
          },
        },
      },
      simulatedRuns: [
        { run: 1, payload: { grandeza: 'energia_cinetica', formula: '0.5*m*v^2', valor: 50, unidade: 'J' } },
        { run: 2, payload: { grandeza: 'energia_cinetica', formula: 'm*v^2', valor: 100, unidade: 'J' } },
        { run: 3, payload: { grandeza: 'energia_cinetica', formula: '0.5*m*v^2', valor: 50, unidade: 'J' } },
        { run: 4, payload: { grandeza: 'energia_cinetica', formula: 'm*v^2', valor: 100, unidade: 'J' } },
        { run: 5, payload: { grandeza: 'energia_cinetica', formula: '0.5*m*v^2', valor: 50, unidade: 'N' } },
      ],
    },
  };

  function getDocument(docId) {
    const doc = DOCUMENTS[docId];
    if (!doc) {
      throw new RangeError(`Documento sintético desconhecido: "${docId}".`);
    }
    return doc;
  }

  function validateFieldSchema(spec, val) {
    if (val === undefined || val === null) {
      return `Campo obrigatório "${spec.key}" ausente.`;
    }
    if (spec.type === 'string') {
      if (typeof val !== 'string' || val.trim().length === 0) {
        return `Campo "${spec.key}" deve ser texto não vazio.`;
      }
      return null;
    }
    if (spec.type === 'date') {
      if (typeof val !== 'string' || !ISO_DATE_RE.test(val)) {
        return `Campo "${spec.key}" deve usar formato ISO AAAA-MM-DD.`;
      }
      const d = new Date(`${val}T00:00:00Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== val) {
        return `Campo "${spec.key}" contém data inválida.`;
      }
      return null;
    }
    if (spec.type === 'positive_number') {
      if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) {
        return `Campo "${spec.key}" deve ser número finito > 0.`;
      }
      return null;
    }
    if (spec.type === 'enum') {
      if (typeof val !== 'string' || !spec.values.includes(val)) {
        return `Campo "${spec.key}" deve ser um de [${spec.values.join(', ')}].`;
      }
      return null;
    }
    return null;
  }

  /**
   * Validates structural schema only (does NOT compare against ground truth).
   */
  function validateSchema(docId, payloadInput) {
    const doc = getDocument(docId);
    let parsed = payloadInput;
    if (typeof payloadInput === 'string') {
      try {
        parsed = JSON.parse(payloadInput);
      } catch (err) {
        return { valid: false, errors: [`JSON inválido: ${err.message}`], fieldErrors: {}, parsed: null };
      }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { valid: false, errors: ['A saída deve ser um objeto JSON.'], fieldErrors: {}, parsed: null };
    }

    const errors = [];
    const fieldErrors = {};
    for (const spec of doc.schemaFields) {
      const msg = validateFieldSchema(spec, parsed[spec.key]);
      if (msg) {
        errors.push(msg);
        fieldErrors[spec.key] = msg;
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      fieldErrors,
      parsed,
    };
  }

  function valuesMatch(spec, expected, got) {
    if (got === undefined || got === null) return false;
    if (spec.type === 'positive_number') {
      return typeof got === 'number' && Math.abs(got - expected) <= 1e-9;
    }
    return String(got).trim() === String(expected).trim();
  }

  /**
   * Evaluates structural schema compliance AND semantic content accuracy vs. ground truth.
   */
  function evaluateExtraction(docId, payloadInput) {
    const doc = getDocument(docId);
    const schema = validateSchema(docId, payloadInput);
    const obj = schema.parsed || {};

    let correctFields = 0;
    const fields = doc.schemaFields.map((spec) => {
      const expected = doc.groundTruth[spec.key];
      const got = obj[spec.key];
      const schemaOk = schema.parsed !== null && !schema.fieldErrors[spec.key];
      const contentOk = schemaOk && valuesMatch(spec, expected, got);
      if (contentOk) correctFields++;
      return {
        key: spec.key,
        label: spec.label,
        expected,
        got: got === undefined ? null : got,
        schemaOk,
        contentOk,
        schemaMsg: schema.fieldErrors[spec.key] || null,
      };
    });

    const fieldAccuracy = correctFields / doc.schemaFields.length;
    const exactMatch = schema.valid && correctFields === doc.schemaFields.length;
    const silentFailure = schema.valid && !exactMatch;

    return {
      docId,
      schemaValid: schema.valid,
      schemaErrors: schema.errors,
      fields,
      correctFields,
      totalFields: doc.schemaFields.length,
      fieldAccuracy,
      exactMatch,
      silentFailure,
      parsed: schema.parsed,
    };
  }

  /**
   * Evaluates repeated executions: schema pass rate, exact content rate, and majority agreement.
   */
  function evaluateConsistency(docId, runsInput) {
    const doc = getDocument(docId);
    const runs = runsInput || doc.simulatedRuns;
    if (!Array.isArray(runs) || runs.length === 0) {
      throw new TypeError('O conjunto de execuções deve ser um array não vazio.');
    }

    const canonicalCounts = new Map();
    let schemaPassCount = 0;
    let contentPassCount = 0;
    let silentFailureCount = 0;

    const evaluated = runs.map((entry, idx) => {
      const payload = entry && entry.payload !== undefined ? entry.payload : entry;
      const runId = entry && entry.run !== undefined ? entry.run : idx + 1;
      const ev = evaluateExtraction(docId, payload);
      if (ev.schemaValid) schemaPassCount++;
      if (ev.exactMatch) contentPassCount++;
      if (ev.silentFailure) silentFailureCount++;

      const canonical = ev.parsed
        ? JSON.stringify(doc.schemaFields.map((s) => ev.parsed[s.key] ?? null))
        : `__invalid_${idx}`;
      canonicalCounts.set(canonical, (canonicalCounts.get(canonical) || 0) + 1);
      return { run: runId, ...ev };
    });

    let maxAgreement = 0;
    for (const c of canonicalCounts.values()) {
      if (c > maxAgreement) maxAgreement = c;
    }

    const n = evaluated.length;
    return {
      docId,
      runsCount: n,
      evaluated,
      schemaPassRate: schemaPassCount / n,
      contentPassRate: contentPassCount / n,
      silentFailureRate: silentFailureCount / n,
      majorityAgreementRate: maxAgreement / n,
    };
  }

  const api = {
    DOCUMENTS,
    getDocument,
    validateSchema,
    evaluateExtraction,
    evaluateConsistency,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.D03 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
