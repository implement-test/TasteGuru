// 음식 사진 배경 지우기 (Cloudflare Images의 segment=foreground, BiRefNet 모델)
// 이미 배경이 투명한 사진은 그대로 두고, 나머지는 배경을 지운 투명 PNG로 바꾼다.
// 무료 한도(월 5,000건)를 넘거나 실패하면 null을 돌려주고, 부르는 쪽은 원본을 그대로 저장한다.

/** 배경을 지운 사진의 긴 변 최대 길이 */
export const CUTOUT_MAX_SIDE = 1024
/** 외부 사진을 가져올 때 최대 크기와 대기 시간 */
const FETCH_MAX_BYTES = 8 * 1024 * 1024
const FETCH_TIMEOUT_MS = 8000

const toStream = (bytes: ArrayBuffer) => new Blob([bytes]).stream()

/** 사진을 32px 안쪽 PNG로 줄여 픽셀을 읽는다 (투명도 검사용) */
async function thumbnailPixels(images: ImagesBinding, bytes: ArrayBuffer) {
  const out = await images
    .input(toStream(bytes))
    .transform({ width: 32, height: 32, fit: 'scale-down' })
    .output({ format: 'image/png' })
  return decodePng(new Uint8Array(await out.response().arrayBuffer()))
}

/**
 * 사진 가장자리 픽셀 중 투명한(알파 < 200) 것의 비율.
 * 배경이 투명한 사진은 가장자리가 대부분 비어 있다.
 */
export function transparentEdgeRatio(img: DecodedImage): number {
  const { width: w, height: h, alpha } = img
  if (!alpha) return 0
  let edge = 0
  let clear = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x !== 0 && y !== 0 && x !== w - 1 && y !== h - 1) continue
      edge++
      if (alpha[y * w + x] < 200) clear++
    }
  }
  return edge ? clear / edge : 0
}

/** 전체 픽셀 중 불투명한(알파 ≥ 128) 것의 비율 */
export function opaqueRatio(img: DecodedImage): number {
  if (!img.alpha) return 1
  let n = 0
  for (const a of img.alpha) if (a >= 128) n++
  return n / img.alpha.length
}

/** 이미 배경이 투명한 사진인지 */
export const isAlreadyTransparent = (img: DecodedImage) => transparentEdgeRatio(img) >= 0.1

/**
 * 배경을 지운 투명 PNG. 이미 투명하거나, 배경 지우기에 실패했거나,
 * 결과가 거의 텅 비면(음식까지 지워진 경우) null
 */
export async function cutoutBackground(images: ImagesBinding | undefined, bytes: ArrayBuffer): Promise<ArrayBuffer | null> {
  if (!images) return null
  try {
    if (isAlreadyTransparent(await thumbnailPixels(images, bytes))) return null
    const out = await images
      .input(toStream(bytes))
      .transform({ width: CUTOUT_MAX_SIDE, height: CUTOUT_MAX_SIDE, fit: 'scale-down' })
      .transform({ segment: 'foreground' })
      .output({ format: 'image/png' })
    const png = await out.response().arrayBuffer()
    if (opaqueRatio(await thumbnailPixels(images, png)) < 0.02) return null
    return png
  } catch (e) {
    console.error('cutout failed', e)
    return null
  }
}

/** 외부 사진 주소에서 사진을 받아 온다. 사진이 아니거나 실패하면 null */
export async function fetchImageBytes(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { accept: 'image/*' } })
    if (!res.ok) return null
    const type = res.headers.get('content-type') ?? ''
    if (type && !type.startsWith('image/') && !type.startsWith('application/octet-stream')) return null
    if (Number(res.headers.get('content-length') ?? 0) > FETCH_MAX_BYTES) return null
    const buf = await res.arrayBuffer()
    return buf.byteLength > 0 && buf.byteLength <= FETCH_MAX_BYTES ? buf : null
  } catch {
    return null
  }
}

// ── 작은 PNG 해석기 (8비트, 팔레트는 1·2·4·8비트, 인터레이스 없음) ──

export type DecodedImage = { width: number; height: number; alpha: Uint8Array | null }

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Response(data).body!.pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** PNG의 알파 채널만 꺼낸다. 알파가 없는 PNG면 alpha = null */
export async function decodePng(buf: Uint8Array): Promise<DecodedImage> {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  if (buf.length < 33 || view.getUint32(0) !== 0x89504e47) throw new Error('not a png')
  let pos = 8
  let width = 0
  let height = 0
  let depth = 0
  let colorType = 0
  let interlace = 0
  let trns: Uint8Array | null = null
  const idat: Uint8Array[] = []
  while (pos + 8 <= buf.length) {
    const len = view.getUint32(pos)
    const type = String.fromCharCode(...buf.subarray(pos + 4, pos + 8))
    const data = buf.subarray(pos + 8, pos + 8 + len)
    if (type === 'IHDR') {
      width = view.getUint32(pos + 8)
      height = view.getUint32(pos + 12)
      depth = data[8]
      colorType = data[9]
      interlace = data[12]
    } else if (type === 'tRNS') trns = data
    else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    pos += 12 + len
  }
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[colorType]
  if (!channels) throw new Error(`unsupported png color type ${colorType}`)
  // 알파가 없는 형식은 픽셀을 풀 필요가 없다 (그레이·RGB의 tRNS 한 색 투명은 무시)
  if (colorType === 0 || colorType === 2 || (colorType === 3 && !trns)) return { width, height, alpha: null }
  const okDepth = colorType === 3 ? [1, 2, 4, 8].includes(depth) : depth === 8
  if (!okDepth || interlace !== 0) throw new Error(`unsupported png (depth ${depth}, interlace ${interlace})`)

  const joined = new Uint8Array(idat.reduce((n, d) => n + d.length, 0))
  let o = 0
  for (const d of idat) {
    joined.set(d, o)
    o += d.length
  }
  const raw = await inflate(joined)
  // 한 줄의 바이트 수와 필터가 비교하는 앞 픽셀 거리(바이트)
  const stride = colorType === 3 ? Math.ceil((width * depth) / 8) : width * channels
  const bpp = colorType === 3 ? 1 : channels
  const prev = new Uint8Array(stride)
  const cur = new Uint8Array(stride)
  const alpha = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1)
    const filter = raw[start]
    for (let i = 0; i < stride; i++) {
      const x = raw[start + 1 + i]
      const a = i >= bpp ? cur[i - bpp] : 0
      const b = prev[i]
      const c = i >= bpp ? prev[i - bpp] : 0
      let v: number
      if (filter === 0) v = x
      else if (filter === 1) v = x + a
      else if (filter === 2) v = x + b
      else if (filter === 3) v = x + ((a + b) >> 1)
      else {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)
      }
      cur[i] = v & 0xff
    }
    for (let px = 0; px < width; px++) {
      if (colorType === 3) {
        const bit = px * depth
        const idx = (cur[bit >> 3] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1)
        alpha[y * width + px] = trns && idx < trns.length ? trns[idx] : 255
      } else alpha[y * width + px] = cur[px * channels + channels - 1]
    }
    prev.set(cur)
  }
  return { width, height, alpha }
}
