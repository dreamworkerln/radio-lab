import React from 'react';
import { createRoot } from 'react-dom/client';
import SpectraPage from './spectra/SpectraPage';
import './styles.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><SpectraPage /></React.StrictMode>);
