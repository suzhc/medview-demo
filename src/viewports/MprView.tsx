// MPR 多平面重组视图：把同一个三维 Volume 同时投影到轴位/矢状位/冠状位三个正交平面。
//
// 三个 viewport 共享同一个 Volume（同一坐标系），因此 Crosshairs（十字定位）工具能在
// 三视图间联动：在任一视图点击/拖动，另两个视图会跳到对应的解剖位置。
//
// 鼠标：左键 = 十字定位，右键 = 缩放，中键 = 平移，滚轮 = 翻层。

import { useEffect, useRef, useState } from 'react'
import {
  RenderingEngine,
  getRenderingEngine,
  setVolumesForViewports,
  Enums,
} from '@cornerstonejs/core'
import {
  ToolGroupManager,
  CrosshairsTool,
  PanTool,
  ZoomTool,
  StackScrollTool,
  Enums as csToolsEnums,
} from '@cornerstonejs/tools'
import { buildVolume } from '../cornerstone/buildVolume'

const ENGINE_ID = 'mpr-engine'
const TOOLGROUP_ID = 'mpr-toolgroup'
const VP = {
  axial: 'mpr-axial',
  sagittal: 'mpr-sagittal',
  coronal: 'mpr-coronal',
} as const

const { MouseBindings } = csToolsEnums
const { ViewportType, OrientationAxis } = Enums

// 每个平面一种参考线颜色，方便辨认。
const referenceLineColors: Record<string, string> = {
  [VP.axial]: 'rgb(220, 60, 60)',
  [VP.sagittal]: 'rgb(220, 200, 60)',
  [VP.coronal]: 'rgb(60, 200, 120)',
}

interface Props {
  imageIds: string[]
}

export function MprView({ imageIds }: Props) {
  const axialRef = useRef<HTMLDivElement>(null)
  const sagittalRef = useRef<HTMLDivElement>(null)
  const coronalRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    const elements = [axialRef.current, sagittalRef.current, coronalRef.current]
    if (elements.some((el) => !el) || imageIds.length === 0) return

    let cancelled = false

    async function setup() {
      setStatus('loading')
      try {
        getRenderingEngine(ENGINE_ID)?.destroy()

        // 解析元数据并构建体数据（耗时步骤）。
        const { volumeId } = await buildVolume(imageIds)
        if (cancelled) return

        const engine = new RenderingEngine(ENGINE_ID)
        const background: [number, number, number] = [0, 0, 0]
        engine.setViewports([
          {
            viewportId: VP.axial,
            type: ViewportType.ORTHOGRAPHIC,
            element: axialRef.current!,
            defaultOptions: { orientation: OrientationAxis.AXIAL, background },
          },
          {
            viewportId: VP.sagittal,
            type: ViewportType.ORTHOGRAPHIC,
            element: sagittalRef.current!,
            defaultOptions: { orientation: OrientationAxis.SAGITTAL, background },
          },
          {
            viewportId: VP.coronal,
            type: ViewportType.ORTHOGRAPHIC,
            element: coronalRef.current!,
            defaultOptions: { orientation: OrientationAxis.CORONAL, background },
          },
        ])

        const viewportIds = [VP.axial, VP.sagittal, VP.coronal]
        await setVolumesForViewports(engine, [{ volumeId }], viewportIds)
        if (cancelled) return
        engine.renderViewports(viewportIds)

        // 工具组：十字定位联动三视图。
        if (ToolGroupManager.getToolGroup(TOOLGROUP_ID)) {
          ToolGroupManager.destroyToolGroup(TOOLGROUP_ID)
        }
        const toolGroup = ToolGroupManager.createToolGroup(TOOLGROUP_ID)!
        toolGroup.addTool(CrosshairsTool.toolName, {
          getReferenceLineColor: (viewportId: string) =>
            referenceLineColors[viewportId] ?? 'rgb(200,200,200)',
        })
        toolGroup.addTool(PanTool.toolName)
        toolGroup.addTool(ZoomTool.toolName)
        toolGroup.addTool(StackScrollTool.toolName)
        viewportIds.forEach((id) => toolGroup.addViewport(id, ENGINE_ID))

        toolGroup.setToolActive(CrosshairsTool.toolName, {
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

        if (!cancelled) setStatus('ready')
      } catch (err) {
        console.error('[MPR] 构建失败', err)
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

  return (
    <div className="mpr-grid">
      <div ref={axialRef} className="viewport mpr-cell" data-label="轴位 Axial" />
      <div ref={sagittalRef} className="viewport mpr-cell" data-label="矢状 Sagittal" />
      <div ref={coronalRef} className="viewport mpr-cell" data-label="冠状 Coronal" />
      {status !== 'ready' && (
        <div className="overlay">
          {status === 'loading' ? '正在解析序列并构建体数据…' : '构建失败，请看控制台'}
        </div>
      )}
    </div>
  )
}
