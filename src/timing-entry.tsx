import React from 'react';
import { createRoot } from 'react-dom/client';
import TimingPage from './TimingPage';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode><TimingPage /></React.StrictMode>
);
