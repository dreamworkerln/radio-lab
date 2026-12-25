import {FS,synthesize,frameCount,makePlan,accumulateFrame,powerDb} from './stft-core.mjs';

export function mountStftLab(root){
  root.classList.add('stft-lab');
  root.innerHTML=`
    <div class="stft-top"><div><strong>LoRa · реальный STFT</strong><small>Fs = 2,5 Мвыб/с · Hann · Exact</small></div><div class="stft-row stft-actions"><output data-id="status" aria-live="polite">Подготовка</output><button type="button" data-id="reset">Сбросить параметры</button></div></div>
    <div class="stft-controls">
      <label>FFT size<select data-id="fft"><option>128</option><option selected>256</option><option>512</option><option>1024</option><option>2048</option><option>4096</option></select></label>
      <label>Hop<input data-id="hop" type="number" min="1" max="256" step="1" value="64"></label>
      <label>Spreading Factor<select data-id="sf"><option value="7">SF7</option><option value="8">SF8</option><option value="9">SF9</option><option value="10">SF10</option></select></label>
      <label>Bandwidth<select data-id="bw"><option value="62500">62,5 кГц</option><option value="125000" selected>125 кГц</option><option value="250000">250 кГц</option><option value="500000">500 кГц</option></select></label>
    </div>
    <div class="stft-toolbar"><div class="stft-row"><span>Перекрытие:</span><button type="button" data-ratio="1">0%</button><button type="button" data-ratio=".5">50%</button><button type="button" data-ratio=".25">75%</button><button type="button" data-ratio=".125">87,5%</button><button type="button" data-id="hop1">Hop = 1</button></div><div class="stft-row stft-info"><output data-id="frames"></output><label>Частотный вид <select data-id="freqView"><option value="channel">Полоса LoRa</option><option value="full">Вся полоса I/Q</option></select></label></div></div>
    <div class="stft-metrics">
      <div><small>Шаг частоты</small><strong data-id="deltaF">—</strong></div><div><small>Шаг времени</small><strong data-id="deltaT">—</strong></div>
      <div><small>Длина окна</small><strong data-id="windowT">—</strong></div><div><small>Перекрытие</small><strong data-id="overlap">—</strong></div>
    </div>
    
    <canvas data-id="spectro" role="img" aria-label="Спектрограмма синтезированных сигналов LoRa, вычисленная методом STFT"></canvas>
    <div class="stft-colorbar"></div><div class="stft-scale" data-id="scale"></div>
    <output class="stft-cursor" data-id="cursor">Наведите курсор на спектрограмму для измерения.</output>
    <div class="stft-controls stft-levels">
      <label>Low <output data-id="lowValue">−75 dBFS</output><input type="range" data-id="low" min="-120" max="-6" value="-75"></label>
      <label>High <output data-id="highValue">−6 dBFS</output><input type="range" data-id="high" min="-119" max="0" value="-6"></label>
    </div>
    <div class="stft-row stft-info stft-end"><output data-id="signalInfo"></output><details><summary>О модели</summary><small>Пунктир: границы полосы LoRa. Все полные окна вычисляются; при большом числе кадров колонки объединяются максимумом мощности, без Sparse. Модель не является закодированным LoRa-пакетом.</small></details></div>`;
  const $=id=>root.querySelector('[data-id="'+id+'"]'), canvas=$('spectro'),ctx=canvas.getContext('2d');
  const bitmap=document.createElement('canvas'),bctx=bitmap.getContext('2d');
  const p=[[23,14,53],[32,62,149],[25,140,174],[39,194,152],[238,217,59],[239,76,36]];
  const palette=new Uint8Array(256*3);
  for(let i=0;i<256;i++){const q=i/255*(p.length-1),j=Math.min(p.length-2,Math.floor(q)),a=q-j;for(let k=0;k<3;k++)palette[3*i+k]=Math.round(p[j][k]+(p[j+1][k]-p[j][k])*a)}
  let job=0,result=null,sig=null,timer=null,geom=null,disposed=false;
  function getSignal(){
    const sf=Number($('sf').value),bw=Number($('bw').value);
    if(!sig||sig.sf!==sf||sig.bw!==bw)sig=synthesize(sf,bw);
    return sig;
  }
  function display(){
    let lo=Number($('low').value),hi=Number($('high').value);
    if(lo>=hi){lo=hi-1;$('low').value=lo}
    $('lowValue').textContent=lo+' dBFS';$('highValue').textContent=hi+' dBFS';
    $('scale').innerHTML=[0,.25,.5,.75,1].map(t=>'<span>'+Math.round(lo+(hi-lo)*t)+' dB</span>').join('');
    return {lo,hi};
  }
  function draw(){
    const {lo,hi}=display(),W=canvas.clientWidth,Hh=canvas.clientHeight;if(!W||!Hh)return;
    const dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(W*dpr);canvas.height=Math.round(Hh*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    const left=76,right=18,top=14,bottom=52,pw=W-left-right,ph=Hh-top-bottom;
    if(pw<=0||ph<=0)return;
    const s=result?result.sig:getSignal(),T=s.len/FS,span=$('freqView').value==='full'?FS/2:s.bw*.8;
    const font=Math.max(11,parseFloat(getComputedStyle(root).getPropertyValue('--rl-font-chart'))||15);
    ctx.clearRect(0,0,W,Hh);ctx.fillStyle='#212c3c';ctx.fillRect(left,top,pw,ph);
    if(result){
      const {N,H,K,C,power}=result;
      // Render each original frequency bin. No interpolation along frequency.
      bitmap.width=C;bitmap.height=N;
      const im=bctx.createImageData(C,N);
      for(let k=0;k<N;k++)for(let c=0;c<C;c++){
        const color=3*Math.round(255*Math.max(0,Math.min(1,(powerDb(power[c*N+k])-lo)/(hi-lo)))),o=((N-1-k)*C+c)*4;
        im.data[o]=palette[color];im.data[o+1]=palette[color+1];im.data[o+2]=palette[color+2];im.data[o+3]=255;
      }
      bctx.putImageData(im,0,0);
      const first=((N-1)/2-H/2)/FS,last=((N-1)/2+(K-.5)*H)/FS,df=FS/N;
      const y0=top+(span-(FS/2-df/2))/(2*span)*ph,imageH=FS/(2*span)*ph;
      ctx.save();ctx.beginPath();ctx.rect(left,top,pw,ph);ctx.clip();ctx.imageSmoothingEnabled=false;
      // Each aggregate uses the true interval of frames assigned to it.
      for(let c=0;c<C;c++){
        const a=Math.ceil(c*K/C),b=Math.ceil((c+1)*K/C);
        const x=left+(first+a*H/FS)/T*pw,x2=left+(first+b*H/FS)/T*pw;
        ctx.drawImage(bitmap,c,0,1,N,x,y0,x2-x,imageH);
      }
      ctx.restore();geom={left,top,pw,ph,T,span,first,last};
    }else{
      geom=null;ctx.fillStyle='#d3e2f5';ctx.font=font+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText($('status').textContent==='Нет полных окон'?'Нет полных окон FFT':'Расчёт STFT…',left+pw/2,top+ph/2);
    }
    ctx.lineWidth=.8;ctx.font=font+'px system-ui';ctx.textBaseline='middle';ctx.fillStyle='#334a65';
    for(let i=0;i<=4;i++){
      const y=top+ph*i/4,f=span*(1-i/2);
      ctx.strokeStyle='rgba(255,255,255,.17)';ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(left+pw,y);ctx.stroke();
      ctx.textAlign='right';ctx.fillText((f/1000).toFixed(Math.abs(f)<10000?1:0),left-7,y);
    }
    ctx.textBaseline='top';const ticks=W<500?3:5;
    for(let i=0;i<=ticks;i++){
      const x=left+pw*i/ticks;
      ctx.strokeStyle='rgba(255,255,255,.17)';ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,top+ph);ctx.stroke();
      ctx.textAlign=i===0?'left':i===ticks?'right':'center';ctx.fillText((T*1000*i/ticks).toFixed(2),x,top+ph+6);
    }
    ctx.save();ctx.translate(14,top+ph/2);ctx.rotate(-Math.PI/2);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('Частота, кГц',0,0);ctx.restore();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('Время, мс',left+pw/2,Hh-10);
    ctx.save();ctx.beginPath();ctx.rect(left,top,pw,ph);ctx.clip();ctx.setLineDash([4,4]);ctx.strokeStyle='rgba(255,255,255,.55)';
    for(const f of [-s.bw/2,s.bw/2]){const y=top+(span-f)/(2*span)*ph;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(left+pw,y);ctx.stroke()}
    ctx.restore();
  }
  function schedule(){
    const ticket=++job;clearTimeout(timer);result=null;geom=null;
    const N=Number($('fft').value),H=Math.min(N,Math.max(1,Math.round(Number($('hop').value)||1)));
    $('hop').max=N;$('hop').value=H;
    const s=getSignal(),K=frameCount(s.len,N,H),C=Math.min(K,720);
    $('deltaF').textContent=(FS/N/1000).toFixed(3)+' кГц';$('deltaT').textContent=(H/FS*1e6).toFixed(1)+' мкс';
    $('windowT').textContent=(N/FS*1e6).toFixed(1)+' мкс';$('overlap').textContent=(100*(1-H/N)).toFixed(1)+'%';
    $('signalInfo').textContent='3 up-chirp + 1 down-chirp · Ts = '+(s.ts*1000).toFixed(3)+' мс · Δf чирпа за окно = '+(s.bw/s.ts*N/FS/1000).toFixed(3)+' кГц';
    $('frames').textContent=K.toLocaleString('ru-RU')+' кадров'+(K>C?' · Max: '+C+' колонок':'');
    $('cursor').textContent='Наведите курсор на спектрограмму для измерения.';
    $('status').textContent=K?'Расчёт…':'Нет полных окон';draw();if(!K)return;
    timer=setTimeout(()=>{
      if(disposed||ticket!==job)return;
      const plan=makePlan(N),power=new Float32Array(C*N);
      let m=0,lastUpdate=0;
      function chunk(){
        if(disposed||ticket!==job)return;
        const until=performance.now()+12;
        do{const c=Math.floor(m*C/K);accumulateFrame(plan,s.I,s.Q,m*H,power,c*N);m++}
        while(m<K&&performance.now()<until);
        if(m<K){
          if(performance.now()-lastUpdate>80){$('status').textContent='FFT '+Math.round(100*m/K)+'%';lastUpdate=performance.now()}
          timer=setTimeout(chunk,0);
        }else{result={N,H,K,C,power,sig:s};$('status').textContent='Exact · готово';draw()}
      }
      chunk();
    },50);
  }
  function pointer(e){
    if(!result||!geom)return;
    const g=geom,r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    if(x<g.left||x>g.left+g.pw||y<g.top||y>g.top+g.ph)return;
    const t=(x-g.left)/g.pw*g.T,f=g.span*(1-2*(y-g.top)/g.ph);
    if(t<g.first||t>=g.last){$('cursor').textContent='t = '+(t*1000).toFixed(3)+' мс · вне полных окон';return}
    const {N,H,K,C,power}=result,frame=Math.min(K-1,Math.max(0,Math.floor((t-g.first)*FS/H))),col=Math.floor(frame*C/K);
    const k=Math.round(f*N/FS+N/2);
    if(k<0||k>=N)return;
    $('cursor').textContent='t = '+(t*1000).toFixed(3)+' мс · бин '+((k-N/2)*FS/N/1000).toFixed(2)+' кГц · '+(K>C?'Max ':'')+powerDb(power[col*N+k]).toFixed(1)+' dBFS';
  }
  for(const id of ['fft','sf','bw','hop'])$(id).addEventListener('change',schedule);
  root.querySelectorAll('[data-ratio]').forEach(b=>b.onclick=()=>{$('hop').value=Math.round(Number($('fft').value)*Number(b.dataset.ratio));schedule()});
  $('hop1').onclick=()=>{$('hop').value=1;schedule()};$('freqView').onchange=draw;
  for(const id of ['low','high'])$(id).addEventListener('input',()=>{
    if(Number($('low').value)>=Number($('high').value)){
      if(id==='low')$('high').value=Number($('low').value)+1;else $('low').value=Number($('high').value)-1;
    }draw();
  });
  $('reset').onclick=()=>{$('fft').value='256';$('hop').value=64;$('sf').value='7';$('bw').value='125000';$('low').value=-75;$('high').value=-6;$('freqView').value='channel';schedule()};
  canvas.addEventListener('pointermove',pointer);canvas.addEventListener('pointerdown',pointer);
  const observer=new ResizeObserver(()=>{if(!disposed)draw()});observer.observe(canvas);schedule();
  return ()=>{disposed=true;++job;clearTimeout(timer);observer.disconnect();root.replaceChildren()};
}
