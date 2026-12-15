import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const webPort = Number(env.VITE_WEB_PORT) || 6100;
  const apiTarget = env.VITE_API_TARGET || 'http://127.0.0.1:6001';
  const wsTarget = apiTarget.replace(/^http/, 'ws');

  return {
    plugins: [react(), tailwindcss()],
    optimizeDeps: {
      include: ['three-bvh-csg', 'three-mesh-bvh', 'meshoptimizer'],
    },
    worker: {
      format: 'es',
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three')) return 'vendor-three';
            if (id.includes('node_modules/lucide-react')) return 'vendor-icons';
            if (id.includes('src/data/slicer-schema') || id.includes('src/data/presets/')) {
              return 'slicer-schema-data';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // 0.0.0.0 = cho phép các máy khác trong mạng LAN truy cập (đặt VITE_WEB_HOST=127.0.0.1 để chỉ dùng nội bộ)
      host: env.VITE_WEB_HOST || '0.0.0.0',
      port: webPort,
      allowedHosts: true,
      strictPort: true,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          configure: (proxy) => {
            proxy.removeAllListeners('error');
            proxy.on('error', (err, _req, res) => {
              const code = (err as NodeJS.ErrnoException).code ?? '';
              if (code === 'ECONNRESET' || code === 'EPIPE' || code === 'ECONNREFUSED') {
                if (res && 'writeHead' in res && !res.headersSent) {
                  res.writeHead(503, { 'Content-Type': 'application/json' });
                  res.end(JSON.stringify({ message: 'Backend API is restarting, please retry.' }));
                }
                return;
              }
              console.warn(`[proxy /api] ${err.message}`);
            });
          },
        },
        '/ws': {
          target: wsTarget,
          ws: true,
          configure: (proxy) => {
            proxy.removeAllListeners('error');
            proxy.on('error', (err) => {
              const code = (err as NodeJS.ErrnoException).code ?? '';
              if (code === 'ECONNRESET' || code === 'EPIPE' || code === 'ECONNREFUSED') return;
              console.warn(`[proxy /ws] ${err.message}`);
            });
            proxy.on('proxyReqWs', (_proxyReq, _req, socket) => {
              socket.on('error', () => {
                /* ignore transient client disconnect ECONNRESET */
              });
            });
          },
        },
      },
    },
  };
});
