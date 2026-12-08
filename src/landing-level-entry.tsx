import React from 'react';
import { createRoot } from 'react-dom/client';
import HoverLevelPage from './HoverLevelPage';
import { LANDING_LEVEL } from './vtol/levels/LandingLevel';
import './styles.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><HoverLevelPage level={LANDING_LEVEL}/></React.StrictMode>);
