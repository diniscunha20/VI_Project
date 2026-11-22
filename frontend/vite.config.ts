import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  server: {
    proxy: {
      '^/bgg-cover/[0-9]+$': {
        target: 'https://api.geekdo.com',
        changeOrigin: true,
        rewrite: path => path.replace('/bgg-cover/', '/api/images/'),
      },
    },
  },
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
})
