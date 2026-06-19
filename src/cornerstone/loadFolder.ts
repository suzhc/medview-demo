// 把用户选中的一个文件夹（File[]）变成 Cornerstone 能渲染的、且**按空间位置正确排序**的
// imageId 列表。
//
// wadouri.fileManager.add(file) 把本地 File 登记进加载器，返回形如 `dicomfile:0` 的 imageId。
//
// 排序：不能只按文件名！很多 PACS 导出的文件名是 UID/哈希，文件名顺序 ≠ 解剖层序。必须读
// 每层的 ImagePositionPatient 按空间位置排，否则浏览时滚动看到的层序是乱的。而读位置需要先
// 解析文件，所以这里要 prefetch 元数据，再用 Cornerstone 自带的 sortImageIdsAndGetSpacing 排序
// （它正是 volume loader 内部用来排层的工具）。

import { utilities } from '@cornerstonejs/core'
import { wadouri } from '@cornerstonejs/dicom-image-loader'

/** 看起来不像 DICOM 的文件（如 DICOMDIR、隐藏文件、jpg 预览图）先排除掉。 */
function looksLikeDicom(file: File): boolean {
  const name = file.name.toLowerCase()
  if (name.startsWith('.') || name === 'dicomdir') return false
  return /\.(dcm|dicom|ima|img)$/.test(name) || !name.includes('.')
}

/** 文件名自然排序：作为兜底顺序（空间排序失败时使用）。 */
function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

/** 逐个解析图像，填充元数据缓存——排序和构建 volume 都依赖解析后的元数据。 */
export async function prefetchMetadata(imageIds: string[]): Promise<void> {
  await Promise.all(
    imageIds.map((imageId) => wadouri.loadImage(imageId).promise),
  )
}

export interface LoadedSeries {
  imageIds: string[]
}

/**
 * 注册文件 → 解析元数据 → 按空间位置排序。
 * 返回的 imageIds 已是正确层序，可直接喂给 Stack / Volume。
 */
export async function loadFolder(files: File[]): Promise<LoadedSeries> {
  const dicomFiles = files
    .filter(looksLikeDicom)
    .sort((a, b) => naturalCompare(a.name, b.name))

  const imageIds = dicomFiles.map((file) => wadouri.fileManager.add(file))

  await prefetchMetadata(imageIds)

  try {
    // 按 ImagePositionPatient 在扫描轴上的投影排序，得到真正的解剖层序。
    const { sortedImageIds } = utilities.sortImageIdsAndGetSpacing(imageIds)
    return { imageIds: sortedImageIds }
  } catch (err) {
    // 排序失败（如各层方向不一致/缺位置信息）就退回文件名顺序，至少能浏览。
    console.warn('[loadFolder] 空间排序失败，退回文件名顺序', err)
    return { imageIds }
  }
}
