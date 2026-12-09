import React from 'react';
import { createRoot } from 'react-dom/client';
import HoverLevelPage from './HoverLevelPage';
import { SHAFT_LEVEL } from './vtol/levels/ShaftLevel';
import './styles.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><HoverLevelPage level={SHAFT_LEVEL}/></React.StrictMode>);
