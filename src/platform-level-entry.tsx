import React from 'react';
import { createRoot } from 'react-dom/client';
import HoverLevelPage from './HoverLevelPage';
import { PLATFORM_LEVEL } from './vtol/levels/PlatformLevel';
import './styles.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><HoverLevelPage level={PLATFORM_LEVEL}/></React.StrictMode>);
