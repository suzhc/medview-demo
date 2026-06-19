// DEV-only 日志桥：把浏览器的 console.warn / console.error / 全局错误，以及我们自己的
// debugLog，转发给 Vite dev server（POST /__log），server 端追加写到一个文件，便于终端侧
// 用工具实时监控。
//
// 只桥接 warn/error + debugLog，不桥接普通 console.log——Cornerstone 每层都会打一条 log，
// 全转发会刷屏。warning 才是这类"无报错但渲染不对"问题的高信号来源。

const ENDPOINT = '/__log'

/** 安全序列化：处理循环引用、TypedArray（只摘要长度+样本，避免几 MB 像素数组灌进日志）。 */
function safeJson(value: unknown): string {
  const seen = new WeakSet<object>()
  try {
    return (
      JSON.stringify(value, (_key, val) => {
        if (ArrayBuffer.isView(val)) {
          const arr = val as unknown as {
            length: number
            constructor: { name: string }
            slice: (a: number, b: number) => ArrayLike<number>
          }
          const sample = Array.from(arr.slice(0, 4))
          return `${arr.constructor.name}(len=${arr.length}, [${sample.join(', ')}…])`
        }
        if (typeof val === 'bigint') return val.toString()
        if (val && typeof val === 'object') {
          if (seen.has(val as object)) return '[Circular]'
          seen.add(val as object)
        }
        return val
      }) ?? String(value)
    )
  } catch {
    return String(value)
  }
}

function render(args: unknown[]): string {
  return args.map((a) => (typeof a === 'string' ? a : safeJson(a))).join(' ')
}

function send(line: string): void {
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, line)
    } else {
      void fetch(ENDPOINT, { method: 'POST', body: line, keepalive: true })
    }
  } catch {
    /* 桥接失败不应影响应用本身 */
  }
}

let installed = false

export function installLogBridge(): void {
  if (installed) return
  installed = true

  for (const level of ['warn', 'error'] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      send(`[${level.toUpperCase()}] ${render(args)}`)
      original(...args)
    }
  }

  window.addEventListener('error', (e) => {
    send(`[ERROR] window.onerror: ${e.message} @ ${e.filename}:${e.lineno}\n${e.error?.stack ?? ''}`)
  })
  window.addEventListener('unhandledrejection', (e) => {
    send(`[ERROR] unhandledrejection: ${render([(e as PromiseRejectionEvent).reason])}`)
  })

  send('[DEBUG] log bridge installed')
}

/** 在关键节点打印诊断真值：本地照常打控制台，同时桥接到终端侧日志文件。 */
export function debugLog(...args: unknown[]): void {
  console.log(...args)
  send(`[DEBUG] ${render(args)}`)
}
