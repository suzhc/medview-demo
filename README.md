# MedView

> 🧪 **这是一个 Vibe Coding test。**

一个**纯前端**的浏览器 DICOM 查看器（学习 / demo 项目）。无后端，读取本地 DICOM 文件夹，
直接在浏览器里完成解析与渲染。

## 功能

- 📂 读取本地一个文件夹内的 DICOM 序列
- 🔍 2D 逐层浏览（窗宽窗位 / 翻层 / 缩放 / 平移）
- 🧊 MPR 多平面重组：轴位 / 矢状位 / 冠状位三视图 + 十字定位联动
- 🩻 3D VRT 体绘制，可旋转，可切换骨/软组织/血管/肺等 preset

## 技术栈

- **Vite + React 19 + TypeScript** —— 构建与 UI
- **[Cornerstone3D 5.x](https://www.cornerstonejs.org/)** —— DICOM 解析、2D/MPR/3D 渲染（底层 3D 用 VTK.js）

## 快速开始

```bash
npm install
npm run dev      # 打开 http://localhost:5173
```

点「选择 DICOM 文件夹」，选一套连续断层的 CT/MR 序列（薄层 CT 做 3D 效果最佳），
然后用顶部按钮在「浏览 / MPR / 3D」之间切换。

> 浏览器建议用 Chrome / Edge（对选文件夹与 WebGL 支持最好）。

## 鼠标操作

| 视图 | 左键 | 滚轮 | 右键 | 中键 |
|------|------|------|------|------|
| 浏览 | 窗宽窗位 | 翻层 | 缩放 | 平移 |
| MPR  | 十字定位 | 翻层 | 缩放 | 平移 |
| 3D   | 旋转 | — | 缩放 | 平移 |

## 项目结构与实现说明

见 [`CLAUDE.md`](./CLAUDE.md)——其中记录了 Cornerstone3D 的渲染模型、目录职责，以及
Vite 配置 / StrictMode / 本地文件构建 Volume 等关键坑点。

## 常用命令

```bash
npm run dev      # 开发服务器（HMR）
npm run build    # 类型检查 + 生产构建
npm run lint     # ESLint
npm run preview  # 预览生产构建
```
