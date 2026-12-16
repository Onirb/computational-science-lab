function orbit(m,t) {
  const M=2*Math.PI*((t/m.P-m.q)%1), {e,w,K}=m;
  let E=M;
  for(let j=0;j<30;j++){
    const d=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
    E-=Math.max(-1,Math.min(d,1));
    if(Math.abs(d)<1e-12) break;
  }
  const x=Math.cos(E)-e,y=Math.sqrt(1-e*e)*Math.sin(E);
  const nu=Math.atan2(y,x),c=Math.cos(w),s=Math.sin(w);
  return {M,E,nu,x:x*c-y*s,y:x*s+y*c,rv:K*(Math.cos(w+nu)+e*c)};
}
if(typeof module!=="undefined")module.exports=orbit;
