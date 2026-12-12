import { build } from 'vite';
import config from '../vite.config.ts';
import { fileURLToPath } from 'node:url';
await build({
  ...config,
  configFile: false,
  resolve: {
    alias: { '@appdeploy/client': fileURLToPath(new URL('./fixture.mjs', import.meta.url)) },
  },
});
