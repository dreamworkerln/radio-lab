import { synthesize,makePlan,accumulateFrame,powerDb } from './stft-core.mjs';
const ink='#26384d',blue='#397bdf',purple='#9466d6',teal='#149b9c',amber='#e5a528',grid='#d9e3ef',dark='#101b37';
const T=(x,y,s,o='')=>`<text x="${x}" y="${y}" ${o}>${s}</text>`;
const R=(x,y,w,h,fill,stroke='none',rx=5)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}"/>`;
const L=(x,y,X,Y,c=grid,w=1,d='')=>`<path d="M${x} ${y}L${X} ${Y}" stroke="${c}" stroke-width="${w}" fill="none" ${d}/>`;
const P=(pts,c=blue,w=2,fill='none')=>`<path d="${pts.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' ')}" fill="${fill}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
const S=(h,body,label='Учебная диаграмма')=>`<svg viewBox="0 0 760 ${h}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,sans-serif" font-size="16" fill="${ink}">${body}</svg>`;
const center='text-anchor="middle"', bold='font-weight="650"', small='font-size="13"';
const arrow=(x,y,X,Y,c=ink)=>L(x,y,X,Y,c,2)+P([[X-8*Math.cos(Math.atan2(Y-y,X-x)-.5),Y-8*Math.sin(Math.atan2(Y-y,X-x)-.5)],[X,Y],[X-8*Math.cos(Math.atan2(Y-y,X-x)+.5),Y-8*Math.sin(Math.atan2(Y-y,X-x)+.5)]],c,2);
const box=(x,y,w,h,a,b,c=blue)=>R(x,y,w,h,c+'15',c,9)+T(x+w/2,y+26,a,center+' '+bold)+(b?T(x+w/2,y+47,b,center+' '+small):'');
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const fmt=(v,d=2)=>Number(v.toFixed(d)).toLocaleString('ru-RU');
const hann=u=>.5-.5*Math.cos(2*Math.PI*u);
const pathFn=(x,y,w,h,fn,n=200)=>Array.from({length:n+1},(_,i)=>[x+w*i/n,y-h*fn(i/n)]);
const palette=['#160f35','#25449a','#168caf','#23bf99','#eadb39','#f04c28'];
function color(v,lo=-90,hi=0,gray=false){let q=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));if(gray){let k=Math.round(q*255);return `rgb(${k},${k},${k})`}q*=5;let i=Math.min(4,Math.floor(q)),u=q-i;return '#'+[1,3,5].map(k=>Math.round(parseInt(palette[i].slice(k,k+2),16)*(1-u)+parseInt(palette[i+1].slice(k,k+2),16)*u).toString(16).padStart(2,'0')).join('')}
function heatMap(lo=-90,hi=0,gray=false,intro=false){
  const x=75,y=35,w=650,h=240,nx=200,ny=80;
  const trajectories=[];
  if(intro){
    for(let i=0;i<8;i++)trajectories.push([4+i*6,10+i*6,-112,112,-10]);
    trajectories.push([57,65,112,-112,-12],[67,75,112,-112,-16],[81,94,16,16,-25]);
  }else{
    for(let i=0;i<5;i++)trajectories.push([5+i*12,15+i*12,-105,105,-19]);
    trajectories.push([0,100,-48,-48,-43],[0,100,91,91,-72]);
  }
  const groups=new Map();
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    const t=(i+.5)*100/nx,f=125-(j+.5)*250/ny;
    let v=-99+15*Math.sin(i*17+j*31)*Math.cos(j*11);
    for(const [a,b,f0,f1,power] of trajectories)if(t>=a&&t<=b){
      const d=Math.abs(f-(f0+(f1-f0)*(t-a)/(b-a)));
      v=Math.max(v,power-d*4.8);
    }
    // Reuse a quantized palette; one path per color instead of thousands of DOM nodes.
    const q=Math.round(Math.max(0,Math.min(1,(v-lo)/(hi-lo)))*127)/127;
    const c=color(lo+(hi-lo)*q,lo,hi,gray);
    const d=`M${(x+i*w/nx).toFixed(2)} ${(y+j*h/ny).toFixed(2)}h${(w/nx+.03).toFixed(3)}v${(h/ny+.03).toFixed(3)}h-${(w/nx+.03).toFixed(3)}Z`;
    groups.set(c,(groups.get(c)||'')+d);
  }
  const cells=Array.from(groups,([c,d])=>`<path shape-rendering="crispEdges" fill="${c}" d="${d}"/>`).join('');
  let s=R(x,y,w,h,dark)+cells+T(10,18,'кГц',small)+
    seq(5,i=>L(x-5,y+i*h/4,x,y+i*h/4,ink)+T(x-9,y+5+i*h/4,fmt(125-i*62.5,1),'text-anchor="end" '+small))+
    seq(6,i=>L(x+i*w/5,y+h,x+i*w/5,y+h+5,ink)+T(x+i*w/5,y+h+23,String(i*20),center+' '+small))+
    T(x+w,y+h+44,'Время, мс','text-anchor="end" '+small)+
    seq(100,i=>R(200+i*3.6,330,3.8,13,color(lo+(hi-lo)*i/99,lo,hi,gray),'none',0))+
    T(190,342,lo+' dBFS','text-anchor="end" '+small)+T(568,342,hi+' dBFS',small);
  return S(358,s,'Синтетическая спектрограмма: время в миллисекундах, частота в килогерцах');
}
function tiles(){
  let s=T(380,24,'Пространство STFT-кадров →',center+' '+bold)+
    R(115,66,530,133,purple+'12',purple,6)+R(247,73,266,119,blue+'15',blue,5);
  s+=P([[247,62],[247,49],[513,49],[513,62]],blue,2)+T(380,43,'Viewport · тайлы 3–6',center+' '+bold+' fill="'+blue+'"');
  s+=seq(10,i=>{const x=53+i*66,c=i>=3&&i<=6?blue:i>=1&&i<=8?purple:'#a3b2c4';
    return R(x,82,60,101,'white',c,3)+seq(9,j=>R(x+3+j*6,86,4,93,c+(i===0||i===9?'25':'55'),'none',0))+T(x+30,218,String(i),center+' '+small);
  });
  s+=P([[115,226],[115,236],[645,236],[645,226]],purple,2)+T(380,256,'Prefetch · тайлы 1–8',center+' '+bold+' fill="'+purple+'"');
  s+=seq(3,i=>R(73+i*225,282,15,15,[blue,purple,'#a3b2c4'][i])+T(95+i*225,295,['Видимая область','Предвыборка','Вне коридора'][i],small));
  return S(314,s,'Видимая область, предвыборка и STFT-столбцы внутри тайлов');
}
function maxDiagram(){
  const vals=Array.from({length:8},(_,j)=>Array.from({length:8},(_,i)=>(j===2&&i===3||j===6&&i===6)?1:i===j?.45:.06));
  const c=v=>v>.8?amber:v>.3?'#1aafa9':'#192e50';
  let s=T(230,27,'8 кадров STFT',center+' '+bold)+T(611,27,'LOD 3',center+' '+bold);
  s+=seq(8,j=>seq(8,i=>R(67+i*42,48+j*28,39,25,c(vals[j][i]),'none',2))+R(589,48+j*28,44,25,c(Math.max(...vals[j])),'none',2));
  s+=arrow(420,156,562,156,amber)+T(490,142,'MAX',center+' '+bold)+T(490,181,'по времени',center+' '+small)+T(18,45,'f ↑',small)+T(233,292,'Время →',center)+T(611,292,'1 столбец',center);
  s+=R(67,310,17,17,'#1aafa9')+T(91,324,'Частотная траектория',small)+R(350,310,17,17,amber)+T(375,324,'Короткие сигналы сохранены',small);
  return S(345,s,'Максимум по времени отдельно для каждой частоты');
}
function overlap(N=256,H=64){
  const left=42,right=718,span=N+2*H,scale=(right-left)/span,X=n=>left+n*scale;
  const colors=['#397bdf','#16885d','#bc870a'],axisY=355;
  let s='';
  const tick=2**Math.max(0,Math.round(Math.log2(span/6)));
  for(let n=0;n<=span;n+=tick){
    s+=L(X(n),42,X(n),axisY,grid,1,'stroke-dasharray="3 5"')+
       L(X(n),axisY,X(n),axisY+6,ink,1)+T(X(n),axisY+23,String(n),center+' '+small);
  }
  for(let i=0;i<3;i++){
    const start=i*H,a=X(start),b=N*scale,y=55+i*91,c=colors[i],baseY=y+62;
    s+=T(a+b/2,y-9,`FFT ${i} · ${start}–${start+N-1}`,center+' '+bold)+
       R(a,y,b,69,c+'12',c,6)+P(pathFn(a,baseY,b,54,hann,120),c,3);
  }
  const dimY=23,b=X(N),end=X(H);
  s+=P([[left,dimY+6],[left,dimY],[b,dimY],[b,dimY+6]],colors[0],1.6)+
     T((left+b)/2,dimY-6,`FFT = ${N} отсчётов`,center+' '+small);
  const hopY=326;
  s+=P([[left,hopY-6],[left,hopY],[end,hopY],[end,hopY-6]],colors[0],2)+
    T(end-left>105?(left+end)/2:end+10,hopY+18,`Hop = ${H}`,(end-left>105?center:'')+' fill="'+colors[0]+'" '+bold);
  s+=arrow(left,axisY,right+15,axisY,ink)+T(right,axisY+46,'Номер отсчёта I/Q, n','text-anchor="end"');
  return S(413,s,'Три окна FFT на общей шкале номеров комплексных отсчётов I/Q');
}

function chirpGraph(sf,bw,N,fs=2500000){
  const ts=2**sf/bw,tw=N/fs,ratio=Math.min(1,tw/ts),x=82,y=223,w=635,h=160,a=x+(w-w*ratio)*.28;
  let s=T(380,25,`SF${sf} · BW ${fmt(bw/1000)} кГц · FFT ${N}`,center+' '+bold)+R(x,y-h,w,h,dark,'none',0);
  s+=seq(5,i=>L(x,y-h+i*h/4,x+w,y-h+i*h/4,'#40516e')+T(x-9,y-h+5+i*h/4,fmt((bw/2000)*(1-i/2),3),'text-anchor="end" '+small));
  s+=seq(5,i=>L(x+i*w/4,y-h,x+i*w/4,y,'#40516e')+T(x+i*w/4,y+22,fmt(ts*1000*i/4,3),center+' '+small));
  s+=R(a,y-h,w*ratio,h,'#e5a52838',amber,0)+L(x,y,x+w,y-h,'#35d0b1',3)+T(15,55,'кГц',small)+T(717,265,'Время, мс','text-anchor="end" '+small);
  s+=P([[a,59],[a,48],[a+w*ratio,48],[a+w*ratio,59]],amber,2)+T(a+w*ratio/2,43,'Окно FFT',center+' '+small+' fill="#946311"');
  return S(277,s,'Частота чирпа в килогерцах и выделенное окно FFT');
}
function comparison(){const sig=synthesize(9,125000),nx=112,ny=66;let panels=seq(2,i=>{
  let x=54+i*352,N=i?4096:256,w=308,h=176,y=45;const plan=makePlan(N),groups=new Map(),out=new Float64Array(N);
  for(let a=0;a<nx;a++){out.fill(0);const center=(sig.len-1)*(a+.5)/nx,start=Math.round(center-N/2);
    // Compare on a common time axis; only full windows are evaluated.
    if(start<0||start+N>sig.len)continue;
    accumulateFrame(plan,sig.I,sig.Q,start,out,0);
    for(let b=0;b<ny;b++){const f=92000-(b+.5)*184000/ny,k=Math.max(0,Math.min(N-1,Math.round(N/2+f*N/sig.fs)));
      const v=Math.round(Math.max(-75,Math.min(0,powerDb(out[k])))*2)/2,c=color(v,-75,0);
      const d=`M${(x+a*w/nx).toFixed(2)} ${(y+b*h/ny).toFixed(2)}h${(w/nx+.08).toFixed(3)}v${(h/ny+.08).toFixed(3)}h-${(w/nx+.08).toFixed(3)}Z`;
      groups.set(c,(groups.get(c)||'')+d);
    }
  }
  const pix=Array.from(groups,([c,d])=>`<path shape-rendering="crispEdges" fill="${c}" d="${d}"/>`).join('');
  return T(x+w/2,27,'FFT '+N,center+' '+bold)+R(x,y,w,h,'#e5e9ef','none',0)+pix+
    seq(4,k=>T(x+k*w/3,y+h+19,fmt(sig.len/sig.fs*1000*k/3,1),center+' '+small))+
    T(x+w,y+h+37,'мс','text-anchor="end" '+small)+T(x-5,y+7,'+92','text-anchor="end" '+small)+T(x-5,y+h/2+5,'0','text-anchor="end" '+small)+T(x-5,y+h,'−92','text-anchor="end" '+small)+T(x-3,y-9,'кГц','text-anchor="end" '+small)
  });
  return S(302,panels+seq(100,i=>R(200+i*3.6,277,3.8,12,color(-75+75*i/99,-75,0),'none',0))+T(190,288,'−75 dBFS','text-anchor="end" '+small)+T(568,288,'0 dBFS',small),'Реальный FFT: два размера окна, общая шкала времени, частоты и мощности')
}
const figures={
'01_spectrogram':()=>heatMap(-90,0,false,true),
'02_tabs':()=>S(330,
  box(270,8,220,57,'Источник I/Q','IIqDataSource',teal)+
  arrow(310,65,192,92,teal)+arrow(450,65,568,92,teal)+
  box(64,94,255,60,'Full Span','Выбор полосы частот')+box(441,94,255,60,'Time Overview','Выбор интервала времени')+
  arrow(191,154,322,184,blue)+arrow(568,154,438,184,blue)+
  box(250,186,260,58,'Spectrogram','Время × частота')+arrow(380,244,380,263,blue)+box(250,265,260,58,'I/Q Waveform','Выборка отсчётов',teal)),
'03_stft':()=>{
  let s=T(380,22,'Исходный I/Q-сигнал x[n]',center+' '+bold);
  const cs=[blue,'#16996d',purple,'#c38b18'];
  s+=seq(4,i=>{const x=48+i*151,c=cs[i];return R(x,48,198,84,c+'15',c,4)+T(x+99,45,'окно '+i,center+' '+small+' fill="'+c+'"')});
  s+=P(pathFn(46,90,668,31,u=>Math.sin(2*Math.PI*(8*u+8*u*u))),blue,1.8);
  s+=seq(4,i=>{const x=48+i*151,c=cs[i];return arrow(x+99,133,x+99,168,c)+box(x+54,170,90,47,'FFT '+i,'',c)+arrow(x+99,217,x+99,245,c)+
    R(x+53,247,92,104,c+'0d',c,3)+seq(8,j=>R(x+58,254+j*11,9+65*Math.exp(-((j-2-i*.8)**2)/3),8,c,'none',1))});
  return S(398,s+T(380,372,'Последовательность спектральных кадров',center+' '+bold)+T(380,391,'Каждый кадр становится колонкой спектрограммы',center+' '+small))
},
'04_bins':()=>S(282,T(380,24,'Частотный шаг Δf = Fs / N',center+' '+bold)+seq(6,i=>{const n=128*2**i,v=2500000/n;return T(113,64+i*35,'FFT '+n,'text-anchor="end" '+small)+R(128,47+i*35,480*v/(2500000/128),24,blue)+T(138+480*v/(2500000/128),64+i*35,fmt(v/1000,3)+' кГц',small)})),
'05_comparison':comparison,
'06_hop':()=>overlap(),
'07_hann':()=>{const x=65,y=207,w=640,h=155;
  let s=T(380,24,'Оконная функция Hann',center+' '+bold)+
    seq(3,i=>L(x,y-h*i/2,x+w,y-h*i/2,grid)+T(x-9,y-h*i/2+5,fmt(i/2,1),'text-anchor="end" '+small))+
    L(x,y,x+w,y,ink)+L(x,y,x,y-h-10,ink)+
    L(x,y-h,x+w,y-h,amber,2,'stroke-dasharray="7 5"')+
    P(pathFn(x,y,w,h,hann),blue,3)+
    seq(3,i=>T(x+w*i/2,y+22,['0','N/2','N'][i],center+' '+small))+
    L(88,258,123,258,blue,3)+T(133,263,'Hann',small)+L(350,258,385,258,amber,2,'stroke-dasharray="7 5"')+T(395,263,'Rectangular',small);
  return S(280,s)},
'hann_application':()=>{const x=61,w=646;
  let s=T(380,24,'Сигнал до умножения на окно',center+' '+bold)+
    R(x,42,w,78,'#f3f6fa',grid,0)+L(x,81,x+w,81,grid)+P(pathFn(x,81,w,34,u=>Math.sin(20*Math.PI*u),500),blue,1.8)+
    arrow(380,128,380,162,amber)+T(397,151,'× Hann','fill="#946311" '+bold)+
    T(380,190,'Сигнал после умножения на окно',center+' '+bold)+
    R(x,204,w,82,'#f3f6fa',grid,0)+L(x,245,x+w,245,grid)+
    P(pathFn(x,245,w,36,u=>Math.sin(20*Math.PI*u)*hann(u),500),blue,2)+
    P(pathFn(x,245,w,36,hann),amber,1.3)+P(pathFn(x,245,w,-36,hann),amber,1.3)+
    T(x,307,'0',center+' '+small)+T(x+w/2,307,'N/2',center+' '+small)+T(x+w,307,'N',center+' '+small);
  return S(320,s,'Ослабление краёв сигнала окном Hann')},
'08_response':()=>{const sinc=x=>x===0?1:Math.sin(Math.PI*x)/(Math.PI*x);let s=T(380,25,'Нормированная амплитудная характеристика',center+' '+bold)+seq(5,i=>L(64,46+i*52,713,46+i*52,grid)+T(55,51+i*52,(-20*i)+' dB','text-anchor="end" '+small))+seq(7,i=>L(64+i*649/6,46,64+i*649/6,254,grid)+T(64+i*649/6,273,String(-6+i*2),center+' '+small));
  for(const [c,fn] of [[amber,sinc],[blue,x=>sinc(x)+.5*sinc(x-1)+.5*sinc(x+1)]])s+=P(pathFn(64,254,649,208,u=>Math.max(0,1+20*Math.log10(Math.max(1e-8,Math.abs(fn(12*u-6))))/80),1200),c,2);
  return S(320,s+T(380,300,'Частота в единицах Δf',center+' '+small)+T(110,40,'Rectangular','fill="#946311" '+small)+T(550,40,'Hann','fill="'+blue+'" '+small))},
'09_contrast':()=>heatMap(),
 'iq_band':()=>S(216,T(380,27,'Комплексная полоса I/Q · Fs = 2,5 МГц',center+' '+bold)+R(70,63,310,64,blue+'20',blue,0)+R(380,63,310,64,teal+'20',teal,0)+T(225,101,'Отрицательные частоты',center+' '+small)+T(535,101,'Положительные частоты',center+' '+small)+L(380,50,380,142,ink,1.5,'stroke-dasharray="5 4"')+L(70,127,690,127,ink,2)+seq(3,i=>L(70+i*310,127,70+i*310,137,ink)+T(70+i*310,160,['468,15 МГц','469,4 МГц','470,65 МГц'][i],center+' '+small)+T(70+i*310,181,['−1,25 МГц','0','+1,25 МГц'][i],center+' '+small))),
 'memory':()=>{const K=h=>Math.floor((30000000-1024)/h)+1,v=h=>K(h)*1024*4/2**30;
   let s=T(380,23,'Объём STFT для записи 12 с',center+' '+bold)+T(380,43,'Fs = 2,5 Мвыб/с · FFT 1024 · 4 байта на бин',center+' '+small);
   s+=seq(3,i=>{const [a,b]=[['Кадры при Hop 64',fmt(K(64),0)],['Значения мощности',fmt(K(64)*1024,0)],['Объём при Hop 64',fmt(v(64),2)+' ГиБ']][i];return box(30+i*235,59,225,62,b,a,i===2?teal:blue)});
   s+=seq(5,i=>{const h=[1,16,64,256,1024][i],w=439*v(h)/v(1);return T(113,153+i*36,'Hop '+h,'text-anchor="end" '+small)+R(125,137+i*36,Math.max(1,w),23,i===0?'#d74e4e':blue)+T(135+Math.max(1,w),153+i*36,fmt(v(h),3)+' ГиБ',small)});
   return S(335,s+T(380,329,'Без агрегации, хранение мощности в float32',center+' '+small))},

 'prefetch':()=>S(155,T(380,24,'Prefetch ±100%',center+' '+bold)+seq(3,i=>R(45+i*224,44,220,60,i===1?blue:'#e5d7f7',i===1?blue:purple,6)+T(155+i*224,69,['Предвыборка','Viewport','Предвыборка'][i],center+(i===1?' fill="white"':'')+' '+bold)+T(155+i*224,92,'100 мс',center+(i===1?' fill="white"':'')+' '+small))+T(380,132,'Всего потенциально 300 мс (если границы записи позволяют)',center+' '+small)),
 '10_tiles':tiles,
 '11_atomic':()=>S(282,seq(2,j=>{let s=T(20,66+j*137,j?'ON':'OFF',bold);
   for(let i=0;i<3;i++){const x=89+i*222,y=18+j*137;
     s+=T(x+83,y+14,['Старый кадр','Расчёт','Новый кадр'][i],center+' '+small)+R(x,y+24,174,70,'#e6edf5',grid,4);
     s+=seq(5,k=>{const old=i===0||j&&i===1,ready=old||i===2||k<2,xx=x+4+k*34,c=old?'#38c8c0':amber;
       return R(xx,y+28,31,62,ready?dark:'#d5deea','none',2)+(ready?L(xx+2,y+84,xx+29,y+36,c,2.7)+L(xx+1,y+76,xx+14,y+50,c,1):'')});
     if(i<2)s+=arrow(x+178,y+59,x+216,y+59);
   }
   return s+T(420,124+j*137,j?'Старый кадр остаётся до полной готовности нового':'В середине расчёта видна только часть новых тайлов',center+' '+small)
 }),'Публикация тайлов без Atomic и с Atomic'),

'12_lod':maxDiagram,
 '13_sparse':()=>S(290,seq(2,j=>{let y=73+j*106,s=T(27,y-38,j?'Sparse — каждый 4-й кадр':'Exact — все кадры',bold);
   s+=seq(24,i=>{const x=27+i*29,taken=!j||i%4===0,pulse=i===11;
      return R(x,y,24,46,pulse&&!j?amber:taken?blue:'#f0f3f8',pulse?amber:taken?blue:'#b9c9dc',2)+(pulse&&j?L(x+4,y+8,x+20,y+38,amber,2)+L(x+20,y+8,x+4,y+38,amber,2):'')});
   return s})+T(350,251,'Импульс попал в кадр между выборками Sparse',center+' '+small)+R(120,266,15,15,blue)+T(142,279,'Рассчитан',small)+R(300,266,15,15,'#f0f3f8','#b9c9dc')+T(322,279,'Пропущен',small)+R(480,266,15,15,amber)+T(502,279,'Короткий сигнал',small)),
 '14_architecture':()=>{const items=[['SpectrogramCanvas','Видимый диапазон и параметры'],['StftTilePipeline','Запросы тайлов и кэширование'],['TaskScheduler','Планирование фоновых задач'],['StftLodEngine','StftEngine + FftContextPool: Hann → FFT → power, LOD / Max'],['TypedCache','Готовые тайлы'],['SpectrogramCanvas','Палитра, контраст и отрисовка']];
   return S(442,seq(items.length,i=>box(108,8+i*73,544,56,items[i][0],items[i][1],[teal,blue,purple,blue,amber,teal][i])+(i<items.length-1?arrow(380,64+i*73,380,80+i*73):'')),'Концептуальный путь обработки IQScope, не граф вызовов')},

'15_lora':()=>chirpGraph(7,125000,512)
};
const options=(xs,format=x=>x)=>xs.map(x=>`<option value="${x}">${format(x)}</option>`).join('');
const select=(key,label,xs,format)=>`<label>${label}<select data-k="${key}">${options(xs,format)}</select></label>`;
const slider=(key,label,min,max,val)=>`<label>${label} <output data-o="${key}">${val}</output><input data-k="${key}" type="range" min="${min}" max="${max}" value="${val}"></label>`;
const metric=(a,b)=>`<div><small>${a}</small><strong>${b}</strong></div>`;
const metrics=(m)=>m.map(([a,b])=>metric(a,b)).join('');
function demo(el,name){const shell=(title,controls,buttons='')=>{el.innerHTML=`<section class="stft-teaching-card"><h4>${title}</h4><div class="stft-teaching-controls">${controls}</div>${buttons?'<div class="stft-teaching-presets">'+buttons+'</div>':''}${name==='window'?'<div class="stft-vector"></div><div class="stft-teaching-metrics"></div>':'<div class="stft-teaching-metrics"></div><div class="stft-vector"></div>'}<p class="stft-teaching-note"></p></section>`};const q=k=>el.querySelector('[data-k="'+k+'"]'),get=k=>Number(q(k).value),set=(k,v)=>q(k).value=v,plot=v=>el.querySelector('.stft-vector').innerHTML=v,read=m=>el.querySelector('.stft-teaching-metrics').innerHTML=metrics(m),note=s=>el.querySelector('.stft-teaching-note').textContent=s,btn=(v,s)=>`<button type="button" data-preset="${v}">${s}</button>`;let update,click;
if(name==='window'){
shell('Интерактивная модель FFT и Hop',select('n','FFT size',[128,256,512,1024,2048,4096])+select('fs','Частота дискретизации (Fs)',[192000,1000000,2500000,15000000],v=>v<1e6?fmt(v/1000)+' кГц':fmt(v/1e6)+' МГц')+slider('hop','Hop, отсчётов',1,256,64),[0,50,75,87.5].map(v=>btn(v,v+'%')).join('')+btn('one','Hop = 1'));set('n',256);set('fs',2500000);
update=()=>{const n=get('n'),fs=get('fs');q('hop').max=n;if(get('hop')>n)set('hop',n);const h=get('hop'),time=v=>v<.001?fmt(v*1e6,3)+' мкс':fmt(v*1000,3)+' мс';plot(overlap(n,h));read([['Длительность окна',time(n/fs)],['Шаг по времени',time(h/fs)],['Шаг по частоте',fmt(fs/n/1000,3)+' кГц'],['Перекрытие окон',fmt(100*(1-h/n),2)+'%']]);note('Каждая строка — отдельное окно Hann. Числа над окнами показывают номера первого и последнего I/Q-отсчётов. Горизонтальная шкала общая для всех трёх окон. Hop — сдвиг начала следующего окна.');};click=v=>{set('hop',v==='one'?1:Math.max(1,Math.round(get('n')*(1-Number(v)/100))));update()};
}else if(name==='contrast'){
shell('Интерактивный контраст',slider('low','Low, dB',-150,-1,-90)+slider('high','High, dB',-149,0,0)+select('gray','Палитра',[0,1],v=>v?'Grayscale':'Color'),btn('default','−90…0 dB')+btn('signals','−75…−24 dB')+btn('weak','−85…−55 dB'));
update=(k)=>{let l=get('low'),h=get('high');if(l>=h){if(k==='high')set('low',h-1);else set('high',l+1);l=get('low');h=get('high')}plot(heatMap(l,h,!!get('gray')));read([['Диапазон',h-l+' dB']]);note('Данные неизменны: меняется только отображение мощности.');};click=v=>{const [l,h]={default:[-90,0],signals:[-75,-24],weak:[-85,-55]}[v];set('low',l);set('high',h);update()};
}else if(name==='max'){
shell('Интерактивное сравнение Max и Mean',slider('g','Объединяемых кадров',2,128,16)+slider('p','Длительность импульса, кадров',1,16,1));
update=()=>{const g=get('g');q('p').max=g;const p=get('p'),mean=p/g;read([['Max', '0 dB'],['Mean',fmt(10*Math.log10(mean),2)+' dB'],['Доля импульса',fmt(100*mean,2)+'%']]);const w=468/g,first=Math.floor((g-p)/2);let s=T(285,22,'Мощность отдельных кадров',center+' '+bold)+L(51,146,520,146,ink)+seq(g,i=>R(51+i*w, i>=first&&i<first+p?52:141,Math.max(1,w-.7),i>=first&&i<first+p?94:5,i>=first&&i<first+p?amber:'#b6c5d8','none',1));s+=arrow(526,95,559,95)+R(574,52,60,94,amber)+R(655,146-94*mean,60,Math.max(.5,94*mean),blue)+T(604,166,'Max',center)+T(685,166,'Mean',center)+T(604,44,'1',center+' '+small)+T(685,Math.max(32,139-94*mean),fmt(mean,3),center+' '+small)+T(285,166,'Время →',center+' '+small);plot(S(193,s,'Максимум и среднее линейной мощности'));note('Импульс имеет единичную мощность; фон принят за ноль. Усреднение выполняется в линейной мощности, затем результат переводится в dB.');};
}else if(name==='lora'){
shell('Интерактивный калькулятор LoRa',select('sf','SF',[7,8,9,10,11,12])+select('bw','BW',[62500,125000,250000,500000],v=>fmt(v/1000)+' кГц')+select('n','FFT',[128,256,512,1024,2048,4096]));set('bw',125000);set('n',1024);set('sf',10);
update=()=>{const sf=get('sf'),bw=get('bw'),n=get('n'),fs=2500000,ts=2**sf/bw,tw=n/fs,mu=bw/ts,df=fs/n,sweep=mu*tw;plot(chirpGraph(sf,bw,n,fs));read([['Длительность символа',fmt(ts*1000,3)+' мс'],['Наклон чирпа',fmt(mu/1e6,3)+' кГц/мс'],['Длина окна',fmt(tw*1000,4)+' мс'],['Δf',fmt(df/1000,3)+' кГц'],['Изменение частоты μ·Tw',fmt(sweep/1000,3)+' кГц'],['Изменение в бинах',fmt(sweep/df,2)]]);note(tw>ts?'Окно длиннее символа: μ·Tw — формальная величина без учёта переходов между чирпами. На схеме выделен весь символ.':'Fs = 2,5 МГц. Расчёт изменения частоты действует для участка чирпа без перехода через границу символа.');};
}
if(!update)return;function redraw(k){update(k);el.querySelectorAll('[data-o]').forEach(o=>o.textContent=q(o.dataset.o).value)}el.addEventListener('input',e=>redraw(e.target.dataset.k));el.addEventListener('click',e=>{const v=e.target.closest('button[data-preset]')?.dataset.preset;if(v!==undefined&&click){click(v);redraw()}});redraw();
}
export function mountTeaching(root){root.querySelectorAll('[data-stft-figure]').forEach(el=>{const fn=figures[el.dataset.stftFigure];if(fn){el.classList.add('stft-vector');el.innerHTML=fn()}});root.querySelectorAll('[data-stft-demo]').forEach(el=>{if(!el.dataset.mounted){el.dataset.mounted='true';demo(el,el.dataset.stftDemo)}})}
export function teachingFigure(name){return figures[name]?.()}
