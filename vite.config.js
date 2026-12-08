import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';

const dir = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [vue()],
  // Relative paths so the built page also works from a file server subpath.
  base: './',
  // The Metis admin theme's SCSS uses webpack-style "~pkg" imports.
  resolve: {
    alias: {
      '~bootstrap': dir('node_modules/bootstrap'),
      '~bootstrap-icons': dir('node_modules/bootstrap-icons'),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
        silenceDeprecations: [
          'legacy-js-api',
          'import',
          'global-builtin',
          'color-functions',
          'if-function',
        ],
      },
    },
  },
});
