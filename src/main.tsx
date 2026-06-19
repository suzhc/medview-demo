import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { installLogBridge } from './dev/logBridge'

// 开发模式下把浏览器日志桥接到终端侧（见 src/dev/logBridge.ts + vite.config.ts 的中间件）。
if (import.meta.env.DEV) installLogBridge()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
