
/** Educational real-cosine example, time u=t/Tu. No cyclic prefix or channel. */
export const OFDM_AMPLITUDES = [1,0.6,-0.8] as const;
export function carrier(u:number,k:number):number { return Math.cos(2*Math.PI*k*u); }
export function sumCarriers(u:number,amplitudes:readonly number[]):number {
  return amplitudes.reduce((sum,a,i)=>sum+a*carrier(u,i+1),0);
}
/** Midpoint quadrature over one useful symbol interval; factor 2 normalizes cosine energy. */
export function projectCarrier(amplitudes:readonly number[],k:number,samples=512):number {
  let sum=0;
  for(let n=0;n<samples;n++){const u=(n+.5)/samples;sum+=sumCarriers(u,amplitudes)*carrier(u,k);}
  return 2*sum/samples;
}
export function normalizedSinc(u:number):number {return Math.abs(u)<1e-10?1:Math.sin(Math.PI*u)/(Math.PI*u);}
