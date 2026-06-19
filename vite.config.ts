import fs from 'node:fs'
import { defineConfig, type PluginOption } from 'vite'
import react from '@vitejs/plugin-react'
import { viteCommonjs } from '@originjs/vite-plugin-commonjs'

// DEV-only：接收浏览器经 logBridge POST 过来的日志，追加写到固定文件，便于终端侧实时监控。
// 配套客户端在 src/dev/logBridge.ts。
const BROWSER_LOG_PATH = '/tmp/medview-browser.log'

function browserLogBridge(): PluginOption {
  return {
    name: 'medview-browser-log-bridge',
    apply: 'serve',
    configureServer(server) {
      try {
        fs.writeFileSync(BROWSER_LOG_PATH, '') // 每次启动清空
      } catch {
        /* ignore */
      }
      server.middlewares.use('/__log', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          return res.end()
        }
        let body = ''
        req.on('data', (chunk) => (body += chunk))
        req.on('end', () => {
          try {
            fs.appendFileSync(BROWSER_LOG_PATH, body.endsWith('\n') ? body : body + '\n')
          } catch {
            /* ignore */
          }
          res.statusCode = 204
          res.end()
        })
      })
    },
  }
}

// Cornerstone3D 的 DICOM 加载器用 ES module 格式的 web worker 和按需加载的 WASM 解码器。
// 这几项配置是让 Vite 正确处理它们的关键（否则 dev 模式会报找不到 worker 文件）：
// - viteCommonjs(): dicom-parser 是 CommonJS，需要它转换
// - optimizeDeps.exclude: 别让 Vite 预打包 dicom-image-loader，否则 worker 路径会错乱
// - worker.format 'es': 匹配加载器输出的 ES module worker
// https://www.cornerstonejs.org/docs/getting-started/vue-angular-react-etc/
export default defineConfig({
  plugins: [react(), viteCommonjs(), browserLogBridge()],
  optimizeDeps: {
    exclude: ['@cornerstonejs/dicom-image-loader'],
    include: ['dicom-parser'],
  },
  worker: {
    format: 'es',
  },
})
