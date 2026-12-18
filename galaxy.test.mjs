import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = name => readFileSync(new URL(name, import.meta.url),'utf8');
const data = JSON.parse(read('results.js').trim().replace(/^window.results=/,'').replace(/;$/,''));
const sum = a => a.reduce((x,y)=>x+y,0);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-6);
test('validação escolhe época e configuração antes do teste',()=>{
  assert.equal(data.trials.length,4);
  for (const t of data.trials){
    assert.equal(t.validation.length,10);
    assert.equal(t.best,Math.max(...t.validation));
    assert.equal(t.best_epoch,t.validation.indexOf(t.best)+1);
  }
  assert.equal(data.trials[data.winner].best,Math.max(...data.trials.map(t=>t.best)));
  assert.deepEqual(data.trials.map(t=>!!t.test),[true,true,false,false]);
});
test('recalcula F1 e acurácia a partir das duas matrizes de 600 objetos',()=>{
  for (const {test:t} of data.trials.filter(t=>t.test)){
    const m=t.matrix;
    assert.equal(m.length,4);
    const f=m.map((row,i)=>{
      assert.equal(row.length,4);
      assert.equal(sum(row),150);
      const score=2*row[i]/(150+sum(m.map(r=>r[i])));
      near(score,t.f1[i]);
      return score;
    });
    near(sum(f)/4,t.macro);
    near(sum(m.map((row,i)=>row[i]))/600,t.accuracy);
  }
});
test('painel usa apenas os agregados locais',()=>{
  assert.match(read('index.html'),/href="galaxy.html"/);
  assert.deepEqual([...read('galaxy.html').matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]),['results.js']);
  assert.doesNotMatch(read('results.js'),/"(id|GalaxyID|rgb|examples|pred)"\s*:/i);
});
