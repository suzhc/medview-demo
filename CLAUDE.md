# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

MedView 是一个**纯前端**的浏览器 DICOM 查看器（学习/demo 项目）。读取本地一个文件夹里的
DICOM 序列，提供三种视图：2D 逐层浏览、MPR 多平面重组、3D VRT 体绘制。没有后端——所有
解析与渲染都在浏览器里完成。

## Commands

```bash
npm run dev      # 启动开发服务器（http://localhost:5173），带 HMR
npm run build    # tsc -b 类型检查 + vite 生产构建到 dist/
npm run lint     # ESLint
npm run preview  # 本地预览生产构建产物
```

无测试框架。验证靠 `npm run build`（类型 + 打包，能抓出 worker/WASM 打包问题）加浏览器手测：
选一个 DICOM 文件夹 → 切换浏览/MPR/3D。

## 核心依赖与渲染模型

渲染全部基于 **Cornerstone3D 5.x**（`@cornerstonejs/core` + `/tools` + `/dicom-image-loader`，
底层 3D 走 VTK.js）。理解这个库的心智模型是改动本项目的前提：

- **imageId**：一张图的地址字符串。本地文件经 `wadouri.fileManager.add(file)` 得到形如
  `dicomfile:0` 的 imageId，之后所有渲染/元数据查询都用它寻址。
- **Volume**：一摞 imageId 按几何关系堆成的三维体数据。MPR 和 3D 都基于 Volume；浏览用的
  Stack 不需要。
- **Viewport**：画在某个 `<div>` 上的一个视图。类型决定渲染方式：`STACK`（2D 浏览）、
  `ORTHOGRAPHIC`（MPR 的正交切面）、`VOLUME_3D`（体绘制）。
- **RenderingEngine**：管理一组 Viewport，带唯一 id。
- **ToolGroup / Tools**：鼠标交互。工具先 `addTool` 全局注册（见 `init.ts`），再由各视图的
  ToolGroup 绑定到具体鼠标键并启用。

## 代码结构（src/）

- `cornerstone/init.ts` — 一次性初始化 core / dicom-image-loader / tools，并全局注册工具。
  幂等（用缓存 Promise，防 StrictMode 并发双调用）。注意必须传 `useLegacyMetadataProvider: true`（见坑点）。
- `cornerstone/loadFolder.ts` — `File[]` → 解析元数据 → **按空间位置排序**的 imageId 列表（异步）。
  也导出共享的 `prefetchMetadata`。
- `cornerstone/buildVolume.ts` — imageId 列表 → Volume（含必需的 `volume.load()`）。MPR/3D 用。
- `viewports/StackView.tsx` — 2D 浏览 + 四角影像信息标注（监听 STACK_NEW_IMAGE/VOI_MODIFIED 刷新）。
- `dev/logBridge.ts` — DEV-only：把浏览器 console.warn/error 桥接到 dev server（见「调试」）。
- `viewports/MprView.tsx` — 三正交视图 + Crosshairs 联动。
- `viewports/VolumeView.tsx` — 3D 体绘制 + VRT preset 切换。
- `components/FolderPicker.tsx` — `<input webkitdirectory>` 选文件夹。
- `components/Toolbar.tsx` — 浏览/MPR/3D 模式切换。
- `App.tsx` — 顶层状态（imageIds + mode），按 mode 渲染对应视图。

## 容易踩的坑（动这些地方时务必注意，多数是踩坑后总结的）

- **`dicomImageLoaderInit({ useLegacyMetadataProvider: true })` 不能漏**（`init.ts`）：5.x 默认给
  `dicomfile` 注册的是 `loadImageFromNaturalizedMetadata`，期望元数据预先以 DICOM-JSON 注入；而本地
  文件走 `fileManager.add(File)` 喂原始 blob，没有那份 JSON → 解码失败（全黑）、元数据缺失（MPR 报
  `samplesPerPixel` undefined）。传这个参数才会切回解析 blob 的经典加载器。

- **Vite 配置不能动错**（`vite.config.ts`）：`optimizeDeps.exclude: ['@cornerstonejs/dicom-image-loader']`
  + `worker.format: 'es'` + `viteCommonjs()` 三者缺一，dev 模式会报「找不到 decodeImageFrameWorker.js」。

- **构建 Volume 必须显式 `await volume.load()`**（`buildVolume.ts`）：`createAndCacheVolume` 只建出
  几何正确但**像素为空**的体数据，`setVolumesForViewports` 也不会自动加载像素。漏了它，MPR/3D 就是
  "几何对、却只有零星一层有数据、其余全灰"。

- **本地文件需先 prefetch 元数据**：元数据 provider 只有在文件解析后才返回几何（ImagePositionPatient
  等），而排序和 `createAndCacheVolume` 都需要它。所以 `loadFolder` 里先
  `Promise.all(imageIds.map(id => wadouri.loadImage(id).promise))` 解析全部。大序列较慢，调用方要给 loading 态。

- **层序必须按空间位置排，不能按文件名**（`loadFolder.ts`）：很多 PACS 导出的文件名是 UID/哈希，
  文件名顺序 ≠ 解剖层序。用 `utilities.sortImageIdsAndGetSpacing(imageIds)`（需先 prefetch）。
  MPR/3D 的 volume loader 内部会自己重排，但**浏览的 Stack 直接用给定顺序**，所以排序必须在 loadFolder 做对。

- **StrictMode 双调用 + 同步建引擎 = 黑屏**：StrictMode 同步地 mount→cleanup→mount。若像 StackView
  那样**同步** `new RenderingEngine()`，会被 create→destroy→create 的 churn 搞坏复用画布的 GPU 状态 →
  渲染出纯黑（数据/VOI/画布尺寸都正常却黑）。解法：在建引擎前 `await Promise.resolve(); if (cancelled) return;`
  把创建推迟一个微任务，让"试跑"挂载提前退出。MPR/3D 因引擎创建在 `buildVolume` 长 await 之后天然免疫。
  另外所有视图都遵循幂等模式：建前 `getRenderingEngine(id)?.destroy()` + 销毁同 id ToolGroup，cleanup 里再销毁。

- **VRT preset**：3D 用 `viewport.setProperties({ preset })`，preset 名取自 `CONSTANTS.VIEWPORT_PRESETS`
  （如 `CT-Bone`、`CT-Soft-Tissue`、`CT-Lung`）。切 preset 不必重建 volume，改属性后 `render()` 即可。

## 调试（浏览器运行时 → 终端）

应用在浏览器跑、终端这边看不到 console。`dev/logBridge.ts` + `vite.config.ts` 的 `/__log` 中间件把
浏览器的 `console.warn/error` + 全局错误转发，追加写到 `/tmp/medview-browser.log`。需要实时盯时，用
Monitor 工具 `tail -f` 这个文件即可看到浏览器报错。临时排查具体数值时，在代码里 `import { debugLog }`
打点（会同时进控制台和该日志文件）；排查完记得删掉打点，保留桥本身。

## 鼠标操作约定（各视图一致的设计）

- 浏览：左键=窗宽窗位，滚轮=翻层，右键=缩放，中键=平移
- MPR：左键=十字定位（三视图联动），滚轮=翻层，右键=缩放，中键=平移
- 3D：左键=旋转，右键=缩放，中键=平移
