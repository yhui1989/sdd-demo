import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// vite.config.ts 运行在 Node 环境；项目未安装 @types/node，
// 这里只声明用到的部分，避免 vue-tsc 报 TS2591（不影响运行时）。
declare const process: { env: { PORT?: string } }

// 云端部署平台通过 PORT 注入监听端口（本次为 3000），本地缺省 5173。
const port = Number(process.env.PORT) || 5173

export default defineConfig({
  plugins: [vue()],
  // 发布到云端反向代理域名时，Vite 默认会拦截非白名单 host（Blocked request）。
  // 放开 host 校验，dev/preview 均监听 0.0.0.0 并接受代理域名；端口读 PORT。
  server: {
    host: '0.0.0.0',
    port,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port,
    allowedHosts: true,
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.spec.ts'],
  },
})
