import { useEffect, useState } from 'react'
import { initCornerstone } from './cornerstone/init'
import { loadFolder } from './cornerstone/loadFolder'
import { FolderPicker } from './components/FolderPicker'
import { Toolbar, type ViewMode } from './components/Toolbar'
import { StackView } from './viewports/StackView'
import { MprView } from './viewports/MprView'
import { VolumeView } from './viewports/VolumeView'
import './App.css'

function App() {
  const [ready, setReady] = useState(false)
  const [imageIds, setImageIds] = useState<string[]>([])
  const [mode, setMode] = useState<ViewMode>('stack')
  const [preparing, setPreparing] = useState(false)

  // 应用启动时初始化 Cornerstone（只跑一次）。
  useEffect(() => {
    initCornerstone().then(() => setReady(true))
  }, [])

  async function handlePick(files: File[]) {
    setPreparing(true)
    setImageIds([])
    try {
      // 解析元数据 + 按空间位置排序（保证层序正确），再交给各视图。
      const series = await loadFolder(files)
      setImageIds(series.imageIds)
      setMode('stack')
    } finally {
      setPreparing(false)
    }
  }

  const hasData = imageIds.length > 0

  return (
    <div className="app">
      <header className="topbar">
        <h1>MedView</h1>
        <FolderPicker onPick={handlePick} disabled={!ready} />
        {hasData && (
          <>
            <Toolbar mode={mode} onChange={setMode} />
            <span className="meta">{imageIds.length} 张影像</span>
          </>
        )}
      </header>

      <main className="stage">
        {!ready && <Placeholder text="正在初始化渲染引擎…" />}
        {ready && preparing && <Placeholder text="正在解析序列并排序…" />}
        {ready && !preparing && !hasData && (
          <Placeholder text="请选择一个包含 DICOM 文件的文件夹" />
        )}
        {ready && hasData && mode === 'stack' && <StackView imageIds={imageIds} />}
        {ready && hasData && mode === 'mpr' && <MprView imageIds={imageIds} />}
        {ready && hasData && mode === 'volume' && <VolumeView imageIds={imageIds} />}
      </main>
    </div>
  )
}

function Placeholder({ text }: { text: string }) {
  return <div className="placeholder">{text}</div>
}

export default App
