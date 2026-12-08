import { describe, expect, it } from 'vitest'
import { decodePng, isAlreadyTransparent, opaqueRatio } from '../src/worker/cutout'

const png = (b64: string) => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))

// 8×8 PNG 예시 (Pillow로 만듦)
const RGBA_CUTOUT = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAK0lEQVR4nGNgoBQwwhg2Gin/5RgYGGA468YcRgYGBgYWuFIR7CZQroByAADx9ARKCFnjgAAAAABJRU5ErkJggg=='
const RGB_OPAQUE = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGM8kWLEgA0wYRUdtBIAFmEBbiBAe9oAAAAASUVORK5CYII='
const PALETTE_2BIT_CUTOUT =
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAIAgMAAAC5YVYYAAAADFBMVEUAAABpMmRpWmQ8MmQe+jj3AAAABHRSTlMA////sy1AiAAAABpJREFUeJxjYGBgYGBg5DVmYmBg+urAxAAFABGGAX0iIUgOAAAAAElFTkSuQmCC'
const RGBA_OPAQUE = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAFUlEQVR4nGPkEpH7z4AHMOGTHD4KAEmnAUtYFmMvAAAAAElFTkSuQmCC'

describe('배경 투명도 검사', () => {
  it('가장자리가 투명한 RGBA 사진은 이미 투명한 사진으로 본다', async () => {
    const img = await decodePng(png(RGBA_CUTOUT))
    expect(img.width).toBe(8)
    expect(isAlreadyTransparent(img)).toBe(true)
    expect(opaqueRatio(img)).toBeCloseTo(16 / 64)
  })

  it('팔레트(2비트) PNG의 투명도도 읽는다', async () => {
    const img = await decodePng(png(PALETTE_2BIT_CUTOUT))
    expect(isAlreadyTransparent(img)).toBe(true)
    expect(opaqueRatio(img)).toBeCloseTo(10 / 64) // 양자화로 가운데 일부 픽셀도 투명 색이 됐다
  })

  it('알파가 없거나 모두 불투명한 사진은 배경을 지울 대상이다', async () => {
    const rgb = await decodePng(png(RGB_OPAQUE))
    expect(rgb.alpha).toBeNull()
    expect(isAlreadyTransparent(rgb)).toBe(false)
    expect(isAlreadyTransparent(await decodePng(png(RGBA_OPAQUE)))).toBe(false)
  })
})
