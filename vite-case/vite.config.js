import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { federation } from '@module-federation/vite'

export default defineConfig({
  // `dts: false` only avoids a tsc invocation in this tsconfig-less repro.
  // It is unrelated to the bug.
  plugins: [
    federation({
      name: 'remote',
      filename: 'remoteEntry.js',
      dts: false,
      exposes: { './thing': './src/thing.jsx' },
      shared: {
        react: { singleton: true, requiredVersion: '^19.0.0' },
        'react-dom': { singleton: true, requiredVersion: '^19.0.0' },
      },
    }),
    react(),
  ],
  build: { target: 'esnext', minify: false },
})
