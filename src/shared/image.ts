// 외부(쇼핑몰·검색) 사진 주소 도우미

/**
 * 네이버 phinf 사진 주소(http 전용)의 https 대체 주소.
 * shop1.phinf.naver.net 같은 옛 주소는 https로 바꾸면 열리지 않는 경우가 있어
 * 같은 파일을 https로 주는 pstatic.net 주소로 바꿔 본다. 해당 없으면 null
 */
export function naverPstaticAlternate(url: string): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  const m = u.hostname.match(/^([a-z]+?)\d*\.phinf\.naver\.net$/)
  if (!m) return null
  return `https://${m[1]}-phinf.pstatic.net${u.pathname}${u.search}`
}

/** 사진을 보여 줄 때 차례로 시도할 주소: 원본 → pstatic 대체 주소 → 미리보기 */
export function imageCandidates(src: string | null | undefined, thumbnail?: string | null): string[] {
  const out: string[] = []
  const add = (s: string | null | undefined) => {
    if (s && !out.includes(s)) out.push(s)
  }
  add(src)
  if (src) add(naverPstaticAlternate(src))
  add(thumbnail)
  return out
}
