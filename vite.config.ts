import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/radio-lab/',
  // Separate HTML entry points avoid GitHub Pages SPA routing and allow direct links.
  build: {
    rollupOptions: {
      input: [
        'index.html',
        'constellations/index.html',
        'constellations/qpsk/index.html',
        'constellations/timing/index.html',
        'ofdm/index.html',
        'spectra/index.html',
        'others/index.html',
        'others/pid/index.html',
        'others/vtol/index.html',
        'others/vtol/campaign/index.html',
        'others/vtol/campaign/hovering/index.html',
        'others/vtol/campaign/landing/index.html',
        'others/vtol/campaign/platform/index.html',
        'others/vtol/campaign/takeoff/index.html',
        'others/vtol/campaign/shaft/index.html',
      ],
    },
  },
});
