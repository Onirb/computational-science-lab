import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import orbit from './orbit.js';
global.window={};
await import('./models.js');

test('Kepler and periodicity',()=>{
 for(const m of window.models)for(const e of [0,m.e,.9])for(let i=-5;i<200;i++){
  const a={...m,e},t=i*m.P/31,v=orbit(a,t);
  assert(Math.abs(v.E-e*Math.sin(v.E)-v.M)<1e-10);
  assert(Math.abs(orbit(a,t+a.P).rv-v.rv)<1e-8)
 }
});
if(existsSync(new URL('./observations.js',import.meta.url))){
 await import('./observations.js');
 test('Recovery of both RMS and reduced chi square',()=>{
  window.models.forEach((m,i)=>{
   const data=window.observations[i];assert.equal(data.length,m.n);
   let rss=0,chi=0;
   for(const [date,y,s] of data){
    const err=y*1000-m.gamma-orbit(m,date-m.epoch).rv;
    rss+=err**2;chi+=(err/(1000*s))**2;
   }
   assert(Math.abs(Math.sqrt(rss/m.n)-m.rms)<1e-7);
   assert(Math.abs(chi/(m.n-(i?6:4))-m.chi2red)<1e-7)
  })
 })
}

test('Fase circular e passagem pelo periastro', () => {
  const circular = {...window.models[0], w: 0};
  for (const [fraction, expected] of [[0,1],[0.25,0],[0.5,-1],[0.75,0]]) {
    assert.ok(Math.abs(orbit(circular, fraction*circular.P).rv - expected*circular.K) < 1e-9);
  }
  const m = window.models[1];
  const v = orbit(m, m.q*m.P);
  assert.ok(Math.abs(v.nu) < 1e-10);
  assert.ok(Math.abs(v.rv - m.K*(1+m.e)*Math.cos(m.w)) < 1e-9);
});

test('Navegação entre A01 e A03 e scripts da demonstração pública', () => {
  const html = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  assert.match(html('index.html'), /href="a03\.html"/);
  const page = html('a03.html');
  assert.match(page, /href="index\.html"/);
  const scripts = [...page.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(scripts, ['models.js','orbit.js','app.js']);
  scripts.forEach(name => assert.ok(html(name).length));
});
