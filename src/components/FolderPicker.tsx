// 选文件夹按钮。
//
// 用 <input type="file" webkitdirectory> 让浏览器弹出「选择文件夹」对话框，一次性
// 拿到该文件夹下所有文件。比 showDirectoryPicker() 兼容性好（后者仅 Chromium 系），
// 对 demo 最稳。webkitdirectory 不是标准 React 属性，用 ref 在挂载后手动设上去。

import { useEffect, useRef } from 'react'

interface Props {
  onPick: (files: File[]) => void
  disabled?: boolean
}

export function FolderPicker({ onPick, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.setAttribute('webkitdirectory', '')
      inputRef.current.setAttribute('directory', '')
    }
  }, [])

  return (
    <label className={`folder-picker${disabled ? ' is-disabled' : ''}`}>
      选择 DICOM 文件夹
      <input
        ref={inputRef}
        type="file"
        multiple
        disabled={disabled}
        style={{ display: 'none' }}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          if (files.length) onPick(files)
          e.target.value = '' // 允许再次选同一个文件夹
        }}
      />
    </label>
  )
}
