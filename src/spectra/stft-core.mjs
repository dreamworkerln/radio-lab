export const FS=2500000;
export const FFT_SIZES=[128,256,512,1024,2048,4096];
export function synthesize(sf,bw,fs=FS){
  const ts=2**sf/bw,len=Math.round(4*ts*fs),I=new Float32Array(len),Q=new Float32Array(len);
  let seed=12345678;
  const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return ((seed>>>0)/4294967296-.5)*.045};
  for(let i=0;i<len;i++){
    const t=i/fs,sym=Math.min(3,Math.floor(t/ts)),u=t-sym*ts,sign=sym===3?-1:1;
    const phase=sign*2*Math.PI*(-bw*u/2+bw*u*u/(2*ts));
    I[i]=.8*Math.cos(phase)+noise();Q[i]=.8*Math.sin(phase)+noise();
  }
  return {I,Q,ts,len,bw,sf,fs};
}
export function frameCount(len,N,H){return Math.max(0,Math.floor((len-N)/H)+1)}
export function makePlan(N){
  if(!FFT_SIZES.includes(N))throw new RangeError('FFT size');
  const rev=new Int32Array(N),win=new Float64Array(N),wr=new Float64Array(N/2),wi=new Float64Array(N/2);
  for(let i=0,j=0;i<N;i++){
    rev[i]=j;
    let bit=N>>1;while(bit&&(j&bit)){j^=bit;bit>>=1}j^=bit;
    win[i]=.5-.5*Math.cos(2*Math.PI*i/N);
  }
  for(let i=0;i<N/2;i++){wr[i]=Math.cos(-2*Math.PI*i/N);wi[i]=Math.sin(-2*Math.PI*i/N)}
  return {N,rev,win,wr,wi,r:new Float64Array(N),q:new Float64Array(N)};
}
export function fft(plan,I,Q,start){
  const {N,rev,win,wr,wi,r,q}=plan;
  for(let i=0;i<N;i++){const j=rev[i];r[j]=I[start+i]*win[i];q[j]=Q[start+i]*win[i]}
  for(let len=2;len<=N;len*=2){
    const h=len>>1,step=N/len;
    for(let i=0;i<N;i+=len)for(let j=0,k=0;j<h;j++,k+=step){
      const a=i+j,b=a+h,re=r[b]*wr[k]-q[b]*wi[k],im=r[b]*wi[k]+q[b]*wr[k];
      r[b]=r[a]-re;q[b]=q[a]-im;r[a]+=re;q[a]+=im;
    }
  }
}
export function accumulateFrame(plan,I,Q,start,out,offset){
  fft(plan,I,Q,start);
  const {N,r,q}=plan,norm=4/(N*N),half=N/2;
  for(let k=0;k<N;k++){
    const j=k^half,p=(r[j]*r[j]+q[j]*q[j])*norm;
    if(p>out[offset+k])out[offset+k]=p;
  }
}
export const powerDb=p=>10*Math.log10(Math.max(1e-15,p));
