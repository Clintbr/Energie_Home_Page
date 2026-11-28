import { resolve } from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        galerie: resolve(__dirname, 'galerie.html'),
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
