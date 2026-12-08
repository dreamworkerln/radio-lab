import React from 'react';
import { createRoot } from 'react-dom/client';
import HoverLevelPage from './HoverLevelPage';
import { TAKEOFF_LEVEL } from './vtol/levels/TakeoffLevel';
import './styles.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><HoverLevelPage level={TAKEOFF_LEVEL}/></React.StrictMode>);
