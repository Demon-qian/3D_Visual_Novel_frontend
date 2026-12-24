import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiBaseUrl = env.VITE_API_BASE_URL || '/api';
  const proxyTarget = env.VITE_PROXY_TARGET || 'http://localhost:3000';
  const isServe = command === 'serve';

  if (isServe && !apiBaseUrl.startsWith('/')) {
    throw new Error(
      '开发环境 VITE_API_BASE_URL 必须以 / 开头，才能配置 Vite 代理；生产构建可使用绝对 API 地址',
    );
  }

  return {
    plugins: [react(), tailwindcss()],
    build: {
      // Three.js 单独拆为按需 vendor chunk（随漫游/预览懒加载，不在首屏加载）；
      // 漫游业务 chunk 与 three 各自计体积，避免业务代码增长后逼近 600 kB 阈值。
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.replace(/\\/g, '/').includes('/node_modules/three/')) {
              return 'three';
            }
            return undefined;
          },
        },
      },
    },
    ...(isServe
      ? {
          server: {
            proxy: {
              [apiBaseUrl]: {
                target: proxyTarget,
                changeOrigin: true,
              },
            },
          },
        }
      : {}),
  };
});
