/** Canonical unit-step response, initial displacement and velocity zero. */
export function secondOrderStep(t:number,zeta:number,omega:number):number{
 if(!Number.isFinite(t)||!Number.isFinite(zeta)||!Number.isFinite(omega)||t<0||zeta<0||omega<=0)throw new RangeError('Expected t >= 0, zeta >= 0, omega > 0');
 const x=t*omega;
 if(Math.abs(zeta-1)<1e-8)return 1-(1+x)*Math.exp(-x);
 if(zeta<1){const q=Math.sqrt(1-zeta*zeta);return 1-Math.exp(-zeta*x)*(Math.cos(q*x)+zeta/q*Math.sin(q*x));}
 const q=Math.sqrt(zeta*zeta-1),a=-1/(zeta+q),b=-zeta-q;
 return 1-(b*Math.exp(a*x)-a*Math.exp(b*x))/(b-a);
}
/** Metrics for the teaching explorer, zeta=0 or .1..2, omega positive.
 * 100 normalized time units is beyond the 2% band for all supported positive damping values.
 * Crossing times are sampled at .01 normalized time units.
 */
export function secondOrderMetrics(zeta:number,omega:number){
 if(zeta!==0&&(zeta<.1||zeta>2))throw new RangeError('Damping outside explorer range');
 let t10:number|null=null,t90:number|null=null,lastOutside=0;
 const dt=.01/omega;
 for(let n=0;n<=10000;n++){
  const t=n*dt,y=secondOrderStep(t,zeta,omega);
  if(t10===null&&y>=.1)t10=t;
  if(t90===null&&y>=.9)t90=t;
  if(Math.abs(y-1)>.02)lastOutside=n;
 }
 return {rise:t10===null||t90===null?null:t90-t10,settle:zeta===0?null:(lastOutside+1)*dt,overshoot:zeta<1?100*Math.exp(-Math.PI*zeta/Math.sqrt(1-zeta*zeta)):0};
}
