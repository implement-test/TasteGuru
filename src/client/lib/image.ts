// 업로드 전에 사진을 줄이고 WebP로 바꾼다 (장당 약 300KB 목표). 배경 지우기는 서버에서 한다.
const MAX_SIDE = 1280

export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('사진 파일만 올릴 수 있어요.')
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) throw new Error('이 사진 형식은 열 수 없어요. JPG나 PNG로 올려 주세요.')
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8))
  if (blob && blob.type === 'image/webp') return blob
  // WebP를 지원하지 않는 브라우저(아이폰 사파리 등): 투명한 사진은 PNG, 나머지는 JPEG로
  if (hasTransparency(ctx, w, h)) {
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (png) return png
  }
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  if (!jpeg) throw new Error('사진을 처리하지 못했어요.')
  return jpeg
}

/** 캔버스에 투명한 픽셀이 있는지 (배경이 이미 투명한 사진이면 PNG로 보내 투명함을 지킨다) */
function hasTransparency(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const data = ctx.getImageData(0, 0, w, h).data
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true
  return false
}

/** 배경을 지운 사진(R2에 저장된 PNG)인지. 이런 사진은 자르지 않고 여백을 둬 보여 준다 */
export const isCutoutImage = (src: string) => src.startsWith('/api/images/') && src.endsWith('.png')

/** 브라우저에서 실제로 열리는 첫 번째 사진 주소. 모두 실패하면 null */
export async function firstLoadableImage(urls: string[], timeoutMs = 8000): Promise<string | null> {
  for (const url of urls) {
    const ok = await new Promise<boolean>((resolve) => {
      const img = new Image()
      img.referrerPolicy = 'no-referrer'
      const t = setTimeout(() => resolve(false), timeoutMs)
      img.onload = () => {
        clearTimeout(t)
        resolve(img.naturalWidth > 0)
      }
      img.onerror = () => {
        clearTimeout(t)
        resolve(false)
      }
      img.src = url
    })
    if (ok) return url
  }
  return null
}
