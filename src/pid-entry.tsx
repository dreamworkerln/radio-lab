import React from 'react';
import { createRoot } from 'react-dom/client';
import PidPage from './PidPage';
import './styles.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><PidPage/></React.StrictMode>);
