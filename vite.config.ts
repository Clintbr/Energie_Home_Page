import { existsSync } from 'fs';
import { resolve } from 'path';
import { defineConfig, type Plugin } from 'vite';

function cleanUrlFallback(): Plugin {
  return {
    name: 'clean-url-html-fallback',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url?.split('?')[0] || '/';
        if (url.startsWith('/api/') || url.startsWith('/.netlify/') || url.includes('.')) {
          return next();
        }
        const candidate = resolve(__dirname, `.${url}.html`);
        if (existsSync(candidate)) {
          req.url = `${url}.html`;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [cleanUrlFallback()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        galerie: resolve(__dirname, 'galerie.html'),
        news: resolve(__dirname, 'news.html'),
        admin: resolve(__dirname, 'admin.html'),
        kontakt: resolve(__dirname, 'kontakt.html'),
        energieausweis: resolve(__dirname, 'services/energieausweis-wohngebaeude.html'),
        isfp: resolve(__dirname, 'services/individueller-sanierungsfahrplan.html'),
        foerdermittel: resolve(__dirname, 'services/foerdermittelberatung.html'),
        baubegleitung: resolve(__dirname, 'services/energetische-baubegleitung.html'),
        heizlast: resolve(__dirname, 'services/heizlastberechnung.html'),
        kaufberatung: resolve(__dirname, 'services/energetische-kaufberatung.html'),
        impressum: resolve(__dirname, 'impressum.html'),
        datenschutz: resolve(__dirname, 'datenschutz.html'),
        agb: resolve(__dirname, 'agb.html'),
      },
    },
  },
});
