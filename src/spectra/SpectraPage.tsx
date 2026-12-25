import { useEffect, useRef } from 'react';
import SiteHeader from '../components/SiteHeader';
import StftTheory from '../components/StftTheory';
import { mountStftLab } from './stft-lab.mjs';
import './stft.css';

function StftLab(){
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{ if(root.current) return mountStftLab(root.current); },[]);
  return <div ref={root} id="stft-lab" />;
}
export default function SpectraPage(){
  return <main className="page">
    <SiteHeader active="spectra" />
    <section className="intro">
      <div className="eyebrow">СИГНАЛЫ И СПЕКТРЫ</div>
      <h1>Спектрограмма и <em>STFT</em></h1>
      <p>Спектрограмма показывает изменение спектра сигнала во времени. В этой лаборатории анализируются комплексные I/Q-чирпы LoRa: FFT задаёт длину окна, Hop — шаг между окнами. Spreading Factor (SF) и ширина полосы BW определяют длительность чирпа.</p>
    </section>
    <div className="stft-links"><a href="#stft-lab-heading">Интерактивная лаборатория</a><a href="#stft-section-1">Теория</a><a href="#stft-section-15">Практическое применение LoRa</a><a href={import.meta.env.BASE_URL+'spectra/IQScope_Spectrogram_STFT.html'} download>Скачать автономный HTML</a></div>
    <StftTheory lab={<StftLab />} />
    <footer className="footer"><span>Radio Lab · Сигналы и спектры</span><span>Вычисления выполняются в браузере</span></footer>
  </main>;
}
