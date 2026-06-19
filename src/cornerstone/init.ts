// Cornerstone3D 一次性初始化。
//
// 这里只做三件事：初始化渲染核心、初始化 DICOM 文件加载器、初始化工具系统，
// 并把我们要用到的工具「注册」到全局（addTool）。注册 ≠ 启用——启用是在各个
// 视图里通过 ToolGroup 绑定鼠标键完成的。
//
// dicomImageLoader 的 init() 会注册 `dicomfile` / `wadouri` 图像加载器、元数据 provider，
// 并起 web worker。
//
// ⚠️ 关键：必须传 useLegacyMetadataProvider: true。
// 5.x 默认给 `dicomfile` 注册的是 loadImageFromNaturalizedMetadata——它期望元数据已被
// 预先注入（DICOMweb/PACS 那套 DICOM-JSON 流程）。而我们走本地文件路线，用
// fileManager.add(File) 喂的是原始 blob，没有那份预注入 JSON，于是解码会失败（黑屏）、
// 元数据缺失（MPR 读 samplesPerPixel 报错）。传这个参数会切回经典加载器：真正解析 blob、
// 解码像素、注册对应的元数据 provider，这才是处理本地文件的正确方式。

import { init as coreInit } from '@cornerstonejs/core'
import { init as dicomImageLoaderInit } from '@cornerstonejs/dicom-image-loader'
import {
  init as toolsInit,
  addTool,
  PanTool,
  ZoomTool,
  WindowLevelTool,
  StackScrollTool,
  TrackballRotateTool,
  CrosshairsTool,
} from '@cornerstonejs/tools'

// 用 Promise 而非布尔标志做幂等：StrictMode 会并发地双调用本函数，布尔标志要到末尾才置位，
// 两次调用会同时穿过，导致 worker 等被重复注册。缓存首个 Promise 可保证真正只初始化一次。
let initPromise: Promise<void> | null = null

export function initCornerstone(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await coreInit()
      dicomImageLoaderInit({ useLegacyMetadataProvider: true })
      await toolsInit()

      // 注册全局工具，供各视图的 ToolGroup 启用。
      addTool(PanTool)
      addTool(ZoomTool)
      addTool(WindowLevelTool)
      addTool(StackScrollTool)
      addTool(TrackballRotateTool)
      addTool(CrosshairsTool)
    })()
  }
  return initPromise
}
