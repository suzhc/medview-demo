// 把一组 imageId 构建成一个三维 Volume，供 MPR 和 3D 视图使用。
//
// 关键坑：Cornerstone 的 DICOM 元数据 provider 只有在文件被「解析」之后，才能返回
// ImagePositionPatient / ImageOrientation / PixelSpacing 等几何信息。而 createAndCacheVolume
// 在创建那一刻就要知道这些几何来计算体素维度与层间距。对本地文件来说，文件一开始还没解析，
// 所以必须先 prefetch——逐个把数据集解析进缓存——再创建 volume。
//
// 注意：prefetch 会解析（并解码）每一层，序列很大时会有明显耗时，因此调用方应展示 loading 态。

import { volumeLoader, type Types } from '@cornerstonejs/core'
import { prefetchMetadata } from './loadFolder'

let counter = 0

export interface BuiltVolume {
  volumeId: string
  volume: Types.IImageVolume
}

export async function buildVolume(imageIds: string[]): Promise<BuiltVolume> {
  // 通常调用方（loadFolder）已 prefetch 过，这里是 idempotent 的缓存命中，保险起见再调一次。
  await prefetchMetadata(imageIds)

  // 每次加载用唯一 id，避免和上一套序列的缓存冲突。
  const volumeId = `cornerstoneStreamingImageVolume:medview-${counter++}`
  const volume = await volumeLoader.createAndCacheVolume(volumeId, { imageIds })

  // 关键：createAndCacheVolume 只建出"几何正确但像素为空"的体数据；必须显式 load() 才会
  // 把各层像素流式灌进去。前面 prefetch 已把每层解码缓存，这步基本是从缓存搬运，很快。
  // 漏了这行就是"几何对、却只有零星一层有数据、其余全灰"的根因。
  await volume.load()

  return { volumeId, volume }
}
