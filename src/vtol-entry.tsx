import React from 'react';
import {createRoot} from 'react-dom/client';
import VtolPage from './VtolPage';
import './styles.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><VtolPage/></React.StrictMode>);
