// 3D VRT（体绘制）视图：把整个 Volume 用光线投射渲染成立体图像。
//
// 核心是「传输函数 / preset」：它把 CT 值（HU）映射到颜色与不透明度，决定哪些组织
// 可见、什么颜色。Cornerstone 内置了一批 preset（CT-Bone、CT-Soft-Tissue…），切换
// preset 就能突出不同组织。
//
// 鼠标：左键 = 旋转，右键 = 缩放，中键 = 平移。

import { useEffect, useRef, useState } from 'react'
import {
  RenderingEngine,
  getRenderingEngine,
  setVolumesForViewports,
  Enums,
  type Types,
} from '@cornerstonejs/core'
import {
  ToolGroupManager,
  TrackballRotateTool,
  PanTool,
  ZoomTool,
  Enums as csToolsEnums,
} from '@cornerstonejs/tools'
import { buildVolume } from '../cornerstone/buildVolume'

const ENGINE_ID = 'volume3d-engine'
const VIEWPORT_ID = 'volume3d-viewport'
const TOOLGROUP_ID = 'volume3d-toolgroup'

const { MouseBindings } = csToolsEnums
const { ViewportType, OrientationAxis } = Enums

// 几个常用的 CT 预设，覆盖骨/软组织/血管/肺。
const PRESETS = ['CT-Bone', 'CT-Soft-Tissue', 'CT-Coronary-Arteries-3', 'CT-Lung'] as const

interface Props {
  imageIds: string[]
}

export function VolumeView({ imageIds }: Props) {
  const elementRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [preset, setPreset] = useState<string>(PRESETS[0])

  useEffect(() => {
    const element = elementRef.current
    if (!element || imageIds.length === 0) return

    let cancelled = false

    async function setup() {
      setStatus('loading')
      try {
        getRenderingEngine(ENGINE_ID)?.destroy()

        const { volumeId } = await buildVolume(imageIds)
        if (cancelled) return

        const engine = new RenderingEngine(ENGINE_ID)
        engine.setViewports([
          {
            viewportId: VIEWPORT_ID,
            type: ViewportType.VOLUME_3D,
            element: element!,
            defaultOptions: {
              orientation: OrientationAxis.CORONAL,
              background: [0, 0, 0],
            },
          },
        ])

        await setVolumesForViewports(engine, [{ volumeId }], [VIEWPORT_ID])
        if (cancelled) return

        const viewport = engine.getViewport(VIEWPORT_ID) as Types.IVolumeViewport
        viewport.setProperties({ preset })
        viewport.resetCamera()
        viewport.render()

        if (ToolGroupManager.getToolGroup(TOOLGROUP_ID)) {
          ToolGroupManager.destroyToolGroup(TOOLGROUP_ID)
        }
        const toolGroup = ToolGroupManager.createToolGroup(TOOLGROUP_ID)!
        toolGroup.addTool(TrackballRotateTool.toolName)
        toolGroup.addTool(PanTool.toolName)
        toolGroup.addTool(ZoomTool.toolName)
        toolGroup.addViewport(VIEWPORT_ID, ENGINE_ID)
        toolGroup.setToolActive(TrackballRotateTool.toolName, {
          bindings: [{ mouseButton: MouseBindings.Primary }],
        })
        toolGroup.setToolActive(PanTool.toolName, {
          bindings: [{ mouseButton: MouseBindings.Auxiliary }],
        })
        toolGroup.setToolActive(ZoomTool.toolName, {
          bindings: [{ mouseButton: MouseBindings.Secondary }],
        })

        if (!cancelled) setStatus('ready')
      } catch (err) {
        console.error('[3D] 构建失败', err)
        if (!cancelled) setStatus('error')
      }
    }

    setup()

    return () => {
      cancelled = true
      if (ToolGroupManager.getToolGroup(TOOLGROUP_ID)) {
        ToolGroupManager.destroyToolGroup(TOOLGROUP_ID)
      }
      getRenderingEngine(ENGINE_ID)?.destroy()
    }
  }, [imageIds])

  // 切换 preset：不重建 volume，只改当前 viewport 的传输函数。
  useEffect(() => {
    if (status !== 'ready') return
    const viewport = getRenderingEngine(ENGINE_ID)?.getViewport(
      VIEWPORT_ID,
    ) as Types.IVolumeViewport | undefined
    if (!viewport) return
    viewport.setProperties({ preset })
    viewport.render()
  }, [preset, status])

  return (
    <div className="volume-wrap">
      <div className="preset-bar">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            className={`preset-btn${p === preset ? ' is-active' : ''}`}
            onClick={() => setPreset(p)}
          >
            {p}
          </button>
        ))}
      </div>
      <div ref={elementRef} className="viewport" />
      {status !== 'ready' && (
        <div className="overlay">
          {status === 'loading' ? '正在解析序列并构建体数据…' : '构建失败，请看控制台'}
        </div>
      )}
    </div>
  )
}
