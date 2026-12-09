import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { randomUUID } from 'node:crypto'

export default defineConfig(({ command }) => {
  const version = command === 'build' ? randomUUID() : '';
  return {
    define: { __ZANTRA_BUILD_ID__: JSON.stringify(version) },
    plugins: [react(), {
      name: 'zantra-build-version',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) });
      },
    }],
    test: { environment: 'jsdom', exclude: [...configDefaults.exclude, 'desktop/**'] },
    server: {
      port: 5173,
      host: true,
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: false,
        },
      },
    },
  };
});
