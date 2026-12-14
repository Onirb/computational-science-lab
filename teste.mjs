import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const source = html.match(/function model\([\s\S]*?\n\}/)?.[0];
assert.ok(source, 'Não foi possível localizar o modelo em index.html');
const model = vm.runInNewContext('(' + source + ')', {}, { timeout: 1000 });
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-10, a+' ≠ '+b);

test('brilhos iguais e mesma extinção', () => {
  close(model(18.7,0,false).distance,18.7);
});
test('diferença de 2,5 mag', () => {
  const r = model(18.7,2.5,false);
  close(r.flux,10);
  close(r.ratio,Math.sqrt(10));
  close(r.distance,59.134592245148696);
});
test('extinção na ordem alvo menos referência', () => {
  close(model(18.7,2.5,true).distance,58.8628934736946);
  close(model(18.7,.01,true).ratio,1);
});
test('comparação independente via magnitude absoluta e distâncias em parsecs', () => {
  for (const ref of [10,18.7,25]) for (const dm of [0,.5,2.5,3.5]) for (const dust of [true,false]) {
    const M = 7.8 + 5 - 5*Math.log10(ref*1e6) - (dust ? .063 : 0);
    const pc = 10**((7.8+dm-M+5-(dust ? .073 : 0))/5);
    close(model(ref,dm,dust).distance,pc/1e6);
  }
});
