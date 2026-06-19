// 浏览视图：一个 2D「堆栈」viewport，逐层翻看一套序列，并在四角标注影像信息。
//
// 鼠标操作：左键拖动 = 窗宽窗位，滚轮 = 翻层，右键 = 缩放，中键 = 平移。
//
// 关于幂等：React StrictMode 在开发模式会把 effect 跑两遍（mount→cleanup→mount），
// 而 RenderingEngine / ToolGroup 是带唯一 id 的全局对象，重复创建会冲突。所以创建前
// 先销毁同 id 的旧实例，cleanup 里也彻底销毁；并把引擎创建推迟一个微任务，避免同步
// 反复创建/销毁把画布 GPU 状态搞坏。

import { useEffect, useRef, useState } from 'react'
import {
  RenderingEngine,
  getRenderingEngine,
  metaData,
  Enums,
  type Types,
} from '@cornerstonejs/core'
import {
  ToolGroupManager,
  WindowLevelTool,
  PanTool,
  ZoomTool,
  StackScrollTool,
  Enums as csToolsEnums,
} from '@cornerstonejs/tools'

const ENGINE_ID = 'stack-engine'
const VIEWPORT_ID = 'stack-viewport'
const TOOLGROUP_ID = 'stack-toolgroup'

const { MouseBindings } = csToolsEnums
const { Events } = Enums

interface StackInfo {
  index: number
  total: number
  z?: number
  rows?: number
  columns?: number
  pixelSpacing?: number[]
  sliceThickness?: number
  modality?: string
  seriesDescription?: string
  patientName?: string
  patientId?: string
  windowWidth?: number
  windowCenter?: number
}

/** DICOM 人名（PN）可能是字符串或 { Alphabetic } 对象，统一成字符串。 */
function personName(value: unknown): string | undefined {
  if (!value) return undefined
  if (typeof value === 'string') return value
  if (typeof value === 'object' && 'Alphabetic' in value) {
    return String((value as { Alphabetic: unknown }).Alphabetic)
  }
  return String(value)
}

/** 从当前 viewport + 元数据读出四角标注要显示的信息。 */
function readStackInfo(
  viewport: Types.IStackViewport,
  imageIds: string[],
): StackInfo {
  const imageId = viewport.getCurrentImageId() ?? imageIds[0]
  const index = imageIds.indexOf(imageId)
  const plane = metaData.get('imagePlaneModule', imageId) as
    | Record<string, unknown>
    | undefined
  const series = metaData.get('generalSeriesModule', imageId) as
    | Record<string, unknown>
    | undefined
  const patient = metaData.get('patientModule', imageId) as
    | Record<string, unknown>
    | undefined
  const voi = viewport.getProperties().voiRange

  return {
    index: index < 0 ? 0 : index,
    total: imageIds.length,
    z: (plane?.imagePositionPatient as number[] | undefined)?.[2],
    rows: plane?.rows as number | undefined,
    columns: plane?.columns as number | undefined,
    pixelSpacing: plane?.pixelSpacing as number[] | undefined,
    sliceThickness: plane?.sliceThickness as number | undefined,
    modality: series?.modality as string | undefined,
    seriesDescription: series?.seriesDescription as string | undefined,
    patientName: personName(patient?.patientName),
    patientId: patient?.patientId as string | undefined,
    windowWidth: voi ? voi.upper - voi.lower : undefined,
    windowCenter: voi ? (voi.upper + voi.lower) / 2 : undefined,
  }
}

const fmt = (n: number | undefined, digits = 1) =>
  n === undefined || Number.isNaN(n) ? '—' : n.toFixed(digits)

function CornerOverlay({ info }: { info: StackInfo }) {
  const spacing = info.pixelSpacing
    ? `${fmt(info.pixelSpacing[0], 2)}×${fmt(info.pixelSpacing[1], 2)} mm`
    : '—'
  return (
    <div className="corner-overlay">
      <div className="corner top-left">
        {info.patientName && <div>{info.patientName}</div>}
        {info.patientId && <div>ID: {info.patientId}</div>}
        {info.seriesDescription && <div>{info.seriesDescription}</div>}
      </div>
      <div className="corner top-right">
        <div>W: {fmt(info.windowWidth, 0)}</div>
        <div>L: {fmt(info.windowCenter, 0)}</div>
      </div>
      <div className="corner bottom-left">
        <div>
          Img: {info.index + 1}/{info.total}
        </div>
        <div>Z: {fmt(info.z)} mm</div>
      </div>
      <div className="corner bottom-right">
        {info.modality && <div>{info.modality}</div>}
        <div>
          {info.columns ?? '—'}×{info.rows ?? '—'}
        </div>
        <div>{spacing}</div>
        {info.sliceThickness !== undefined && (
          <div>Thk: {fmt(info.sliceThickness, 2)} mm</div>
        )}
      </div>
    </div>
  )
}

interface Props {
  imageIds: string[]
}

export function StackView({ imageIds }: Props) {
  const elementRef = useRef<HTMLDivElement>(null)
  const [info, setInfo] = useState<StackInfo | null>(null)

  useEffect(() => {
    const element = elementRef.current
    if (!element || imageIds.length === 0) return

    let cancelled = false
    let detachInfo: (() => void) | undefined

    async function setup() {
      // 让出一个微任务再创建引擎。StrictMode 会同步地 mount→cleanup→mount：
      // 推迟到微任务之后，"试跑"挂载会在这里因 cancelled 提前退出，从而避免同步地
      // 反复 new RenderingEngine()/destroy() 把复用画布的 GPU 状态搞坏（黑屏根因）。
      await Promise.resolve()
      if (cancelled) return

      getRenderingEngine(ENGINE_ID)?.destroy()

      const engine = new RenderingEngine(ENGINE_ID)
      engine.enableElement({
        viewportId: VIEWPORT_ID,
        type: Enums.ViewportType.STACK,
        element: element!,
        defaultOptions: { background: [0, 0, 0] },
      })

      const viewport = engine.getViewport(VIEWPORT_ID) as Types.IStackViewport
      // 默认停在序列中间一层，通常比第一层更有信息量。
      await viewport.setStack(imageIds, Math.floor(imageIds.length / 2))
      if (cancelled) return
      viewport.render()

      // 四角标注：翻层(STACK_NEW_IMAGE)、调窗位(VOI_MODIFIED)时都刷新一次。
      const updateInfo = () => {
        if (!cancelled) setInfo(readStackInfo(viewport, imageIds))
      }
      updateInfo()
      element!.addEventListener(Events.STACK_NEW_IMAGE, updateInfo)
      element!.addEventListener(Events.VOI_MODIFIED, updateInfo)
      detachInfo = () => {
        element!.removeEventListener(Events.STACK_NEW_IMAGE, updateInfo)
        element!.removeEventListener(Events.VOI_MODIFIED, updateInfo)
      }

      // 工具组：绑定鼠标键到各交互工具。
      if (ToolGroupManager.getToolGroup(TOOLGROUP_ID)) {
        ToolGroupManager.destroyToolGroup(TOOLGROUP_ID)
      }
      const toolGroup = ToolGroupManager.createToolGroup(TOOLGROUP_ID)!
      toolGroup.addTool(WindowLevelTool.toolName)
      toolGroup.addTool(PanTool.toolName)
      toolGroup.addTool(ZoomTool.toolName)
      toolGroup.addTool(StackScrollTool.toolName)
      toolGroup.setToolActive(WindowLevelTool.toolName, {
        bindings: [{ mouseButton: MouseBindings.Primary }],
      })
      toolGroup.setToolActive(PanTool.toolName, {
        bindings: [{ mouseButton: MouseBindings.Auxiliary }],
      })
      toolGroup.setToolActive(ZoomTool.toolName, {
        bindings: [{ mouseButton: MouseBindings.Secondary }],
      })
      toolGroup.setToolActive(StackScrollTool.toolName, {
        bindings: [{ mouseButton: MouseBindings.Wheel }],
      })
      toolGroup.addViewport(VIEWPORT_ID, ENGINE_ID)
    }

    setup()

    return () => {
      cancelled = true
      detachInfo?.()
      if (ToolGroupManager.getToolGroup(TOOLGROUP_ID)) {
        ToolGroupManager.destroyToolGroup(TOOLGROUP_ID)
      }
      getRenderingEngine(ENGINE_ID)?.destroy()
    }
  }, [imageIds])

  return (
    <div className="stack-wrap">
      <div ref={elementRef} className="viewport" />
      {info && <CornerOverlay info={info} />}
    </div>
  )
}
