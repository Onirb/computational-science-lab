'use strict';
const $=id=>document.getElementById(id),fmt=(x,d=2)=>x.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const samples=window.observations||[null,null],tau=2*Math.PI;
let idx=0,base,m,points,phase,duration,t=0,frame=0,pick,dirty;
const cyan='#81e1ce',gold='#ffca80',text='#bfd0df';
function canvas(id){
 const el=$(id),c=el.getContext('2d'),W=el.clientWidth,H=el.clientHeight,s=Math.min(2,devicePixelRatio);
 if(el.width!==Math.round(W*s)||el.height!==Math.round(H*s)){el.width=Math.round(W*s);el.height=Math.round(H*s)}
 c.setTransform(s,0,0,s,0,0);c.clearRect(0,0,W,H);c.font='12px system-ui';
 function line(x,y,a,b,color,width=1){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()}
 function dot(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
 function label(str,x,y,align='left'){c.fillStyle=text;c.textAlign=align;c.fillText(str,x,y)}
 return {c,W,H,line,dot,label}
}
function sky(v){
 const {c,W,H,line,dot}=canvas('sky');
 if(W<40||H<40)return;
 const r=Math.max(0,Math.min(W/2-16,H/2-26)),co=Math.cos(m.w),si=Math.sin(m.w);
 if(r<2)return;
 const cx=W/2,cy=H/2,bx=cx+r*m.e*co,by=cy-r*m.e*si;
 c.beginPath();c.ellipse(cx,cy,r,r*Math.sqrt(1-m.e*m.e),-m.w,0,tau);c.strokeStyle='#64829f';c.lineWidth=1.4;c.stroke();
 const pos=u=>[bx+r*u.x,by-r*u.y];
 for(let j=0;j<24;j++)dot(...pos(orbit(m,m.P*j/24)),1.7,'#95aabb');
 const [x,y]=pos(v);
 line(bx,by,x,y,'#586d86');line(bx-5,by,bx+5,by,text);line(bx,by-5,bx,by+5,text);
 const dy=-v.rv/m.K*21,sign=Math.sign(dy);
 if(Math.abs(dy)>7){
  line(x,y,x,y+dy,cyan,2);
  for(const dx of [-4,4])line(x,y+dy,x+dx,y+dy-sign*6,cyan,2);
 }
 dot(x,y,14,'#ffcb8026');dot(x,y,8,gold);dot(x,y,4,'#fff3d2');
}
let trace;
function chart(v){
 const {W,H,line,dot,label}=canvas('chart'),L=43,R=W-18,B=H-39;
 const top=18,bot=points.length?H*.55:B,scale=Math.ceil(Math.max(85,...trace.map(Math.abs),...points.map(p=>Math.abs(p.y)+p.s))/20)*20;
 const lim=Math.ceil(Math.max(15,...points.map(p=>Math.abs(p.res)))/10)*10;
 const X=u=>L+(R-L)*u/duration,Y=y=>(top+bot)/2-(bot-top)*y/(2*scale),Z=y=>H*.64+(B-H*.64)*(.5-y/(2*lim));
 function axis(fn,a){
  for(const k of [-a,0,a]){line(L,fn(k),R,fn(k),k?'#233c52':'#49617a');label(k, L-7,fn(k)+4,'right')}
 }
 axis(Y,scale);
 if(points.length){axis(Z,lim);label('Resíduos · m/s',L,H*.605)}
 const n=W<440?3:5;
 for(let j=0;j<=n;j++)label(fmt(phase?j/n:duration*j/n,phase?2:0),X(duration*j/n),B+16,'center');
 label(phase?'Fase orbital':'Dias desde a primeira medida', (R+L)/2,H-2,'center');
 for(let j=1;j<trace.length;j++)line(X(duration*(j-1)/1000),Y(trace[j-1]),X(duration*j/1000),Y(trace[j]),cyan,2);
 for(const p of points){
  const x=X(p.u);line(x,Y(p.y-p.s),x,Y(p.y+p.s),gold);dot(x,Y(p.y),2.6,gold);dot(x,Z(p.res),2.3,gold)
 }
 const x=X(t);line(x,top,x,B,'#daeafa99');dot(x,Y(v.rv),5,'#fff');
 pick=(a,b)=>{
  const nearest=points.map(p=>[Math.min(Math.hypot(X(p.u)-a,Y(p.y)-b),Math.hypot(X(p.u)-a,Z(p.res)-b)),p]).sort((a,b)=>a[0]-b[0])[0];
  stop();
  if(nearest&&nearest[0]<14){
   const p=nearest[1];t=p.u;
   $('point').textContent='Dia '+fmt(p.d)+' · '+fmt(p.y)+' ± '+fmt(p.s)+' m/s · resíduo '+fmt(p.res)+' m/s';
  }else{t=duration*Math.min(1,Math.max(0,(a-L)/(R-L)));hint()}
  draw();
 };
}
function hint(){$('point').textContent=points.length?'Selecione uma medida dourada para conferir o resíduo.':'Selecione um instante para reposicionar a estrela.'}
function draw(){
 const v=orbit(m,t);sky(v);chart(v);
 $('clock').value=Math.round(t/duration*10000);
 $('clockText').textContent=phase?'Fase '+fmt(t/m.P,3):'Dia '+fmt(t);
 $('vel').textContent=fmt(v.rv)+' m/s · '+(Math.abs(v.rv)<.005?'velocidade radial nula':v.rv>0?'afasta-se':'aproxima-se');
 $('eq').textContent='vᵣ − γ = K [cos(ω + ν) + e cos ω] = '+fmt(v.rv)+' m/s';
 const deg=a=>fmt((a*360/tau%360+360)%360,1)+'°';
 $('angles').textContent='Anomalia média M '+deg(v.M)+' · excêntrica E '+deg(v.E)+' · verdadeira ν '+deg(v.nu)+' · ω '+deg(m.w);
}
function build(){
 stop();
 const frac=duration?t/duration:0;
 const e=+$('e').value;
 m={...base,P:base.P*+$('p').value/100,e:e===+base.e.toFixed(3)?base.e:e,w:base.w+ +$('w').value*tau/360};
 dirty=m.P!==base.P||m.e!==base.e||m.w!==base.w;
 phase=$('mode').value==='phase';duration=phase?m.P:m.span;t=frac*duration;
 trace=Array.from({length:1001},(_,j)=>orbit(m,j*duration/1000).rv);
 points=(samples[idx]||[]).map(([date,y,s])=>{
  const d=date-m.epoch;y=y*1000-m.gamma;
  return {d,u:phase?d%m.P:d,y,s:s*1000,res:y-orbit(m,d).rv}
 });
 hint();
 const rms=points.length?Math.sqrt(points.reduce((a,p)=>a+p.res*p.res,0)/points.length):base.rms;
 $('rlabel').textContent=points.length?'RMS dos resíduos':'RMS do ajuste original';
 $('rms').textContent=fmt(rms)+' m/s';$('period').textContent=fmt(m.P)+' dias';$('amp').textContent=fmt(m.K)+' m/s';$('ecc').textContent=fmt(m.e,3);
 $('pv').textContent=fmt(+$('p').value,1)+'%';$('ev').textContent=fmt(m.e,3);$('wv').textContent=$('w').value+'°';
 $('status').textContent=(dirty?'Hipótese manual':'Ajuste ponderado')+' · '+(points.length?points.length+' medições':'somente modelo');
 $('legend').textContent='— Modelo'+(points.length?'   ● Dados ± σ':'');
 $('help').textContent=(points.length?'Série original carregada. ':'A curva usa os parâmetros ajustados às observações. Para ver os pontos e resíduos, carregue star'+(idx+1)+'_radialvelocities.dat. ')+
  'Ajuste da estrela '+(idx+1)+' · '+base.n+' medidas · γ = '+fmt(base.gamma,2)+' m/s · χ² reduzido = '+fmt(base.chi2red)+'.';
 draw();
}
function reset(){
 idx=+$('system').value;base=window.models[idx];t=0;$('e').value=base.e.toFixed(3);$('w').value=0;$('p').value=100;$('message').textContent='';build();
}
function stop(){cancelAnimationFrame(frame);frame=0;$('play').textContent='Animar'}
$('play').onclick=()=>{
 if(frame){stop();return}
 hint();if(t>=duration)t=0;
 let last=performance.now();$('play').textContent='Pausar';
 function step(now){
  t=Math.min(duration,t+Math.min(100,Math.max(0,now-last))*m.P*+$('speed').value/7000);last=now;draw();
  if(t>=duration)stop();else frame=requestAnimationFrame(step)
 }
 frame=requestAnimationFrame(step)
};
$('clock').oninput=()=>{stop();hint();t=duration*$('clock').value/10000;draw()};
$('system').onchange=$('reset').onclick=reset;
$('mode').onchange=()=>{t=0;build()};
for(const k of ['p','e','w'])$(k).oninput=build;
$('chart').onclick=event=>pick(event.offsetX,event.offsetY);
$('files').onchange=async event=>{
 const f=event.target.files[0];if(!f)return;
 try{
  if(f.size>8192)throw Error();
  const raw=await f.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
  const i=['c4ae0e567ea54b1ab8d3bbff72f157ef0911a0c4fee3c545ad8283ddc85b65c4','87d5f382b138ddf39201855e34d0b3ac836f2f1cc8fed2bd1844c45395692ce7'].indexOf(hash);
  if(i<0)throw Error();
  samples[i]=new TextDecoder().decode(raw).trim().split(/\r?\n/).map(row=>row.trim().split(/\s+/).map(Number));
  $('system').value=i;reset();$('message').textContent='Série verificada por SHA-256.';
 }catch{$('message').textContent='Não foi possível verificar o arquivo. Use a cópia original da série em um navegador com HTTPS ou acesso local.'}
 event.target.value='';
};
reset();new ResizeObserver(draw).observe($('chart'));

