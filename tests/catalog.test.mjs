import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const catalog = read('catalogo.html');
const cards = [...catalog.matchAll(/<details data-area="(.)" data-stage="([^"]+)" data-priority="\d+" id="(\w+)">([\s\S]+?)<\/details>/g)];

test('Catálogo · códigos únicos e contadores por área e situação', () => {
  assert.equal(cards.length, 49);
  assert.equal(new Set(cards.map(c => c[3])).size, cards.length);
  for (const [, area, count] of catalog.matchAll(/<button [^>]*data-area="(.*?)"[^>]*>[^<]*\((\d+)\)/g)) {
    assert.equal(cards.filter(c => !area || c[1] === area).length, Number(count));
  }
  for (const stage of ['Disponível', 'Previsto']) {
    assert.ok(catalog.includes(stage + ' (' + cards.filter(c => c[2] === stage).length + ')'));
  }
});

test('Catálogo · apenas demonstrações disponíveis ganham atalhos locais', () => {
  for (const [, , stage, id, body] of cards) {
    const path = body.match(/href="([^"]+)"/)?.[1];
    assert.equal(Boolean(path), stage === 'Disponível', id);
    if (id === 'D03') {
      assert.equal(path, 'experiments/d/d03.html');
      assert.match(read(path), /<textarea id="jsonInput"/);
    } else if (path) assert.ok(read(path).includes('<canvas'), path);
  }
});

test('Navegação · dependências locais existem com a grafia exata', () => {
  const pages = ['index.html', 'a03.html', 'catalogo.html', 'galaxy.html', 'experiments/d/d01.html', 'experiments/d/d02.html', 'experiments/d/d03.html', 'experiments/d/d04.html', 'experiments/d/d07.html', 'experiments/d/d08.html', 'experiments/d/d10.html',
    'experiments/e/e01.html',
    'experiments/e/e02.html',
    'experiments/e/e03.html',
    'experiments/e/e04.html',
    'experiments/e/e06.html',
    'experiments/e/e07.html',
    'experiments/e/e08.html',
    'experiments/e/e09.html',
    ...Array.from({length: 8}, (_, i) => 'experiments/c/c0' + (i+1) + '.html')];
  for (const page of pages) {
    for (const [, ref] of read(page).matchAll(/(?:href|src)="([^"]+)"/g)) {
      const link = new URL(ref, new URL(page, 'file:///lab/'));
      if (link.protocol !== 'file:') continue;
      assert.ok(link.pathname.startsWith('/lab/'), ref);
      let dir = new URL('../', import.meta.url);
      for (const part of link.pathname.slice(5).split('/')) {
        assert.ok(readdirSync(dir).includes(part), page + ' → ' + ref);
        dir = new URL(part + '/', dir);
      }
    }
  }
});
