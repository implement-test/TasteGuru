import { afterEach, describe, expect, it, vi } from 'vitest'
import { activeProvider, naverApiHubProvider, naverHubKeys, plainTitle, SearchError, toCandidates } from '../src/worker/import/providers'
import { cachedSearch, normalizeQuery } from '../src/worker/import/search-cache'
import type { ProductCandidate } from '../src/shared/food'
import type { ProductSearchProvider } from '../src/worker/import/providers'
import { call, memberSession } from './helpers'
import { imageCandidates, naverPstaticAlternate } from '../src/shared/image'

const keyed = (extra: Partial<Env> = {}) => ({ NAVER_HUB_CLIENT_ID: 'hub-id', NAVER_HUB_CLIENT_SECRET: 'hub-secret', ...extra }) as Env

// 실제 API HUB 이미지 검색 응답(2026-10-13 "신라면")을 줄인 것
const SAMPLE = {
  lastBuildDate: 'Tue, 13 Oct 2026 10:46:48 +0900',
  total: 387728,
  start: 1,
  display: 3,
  items: [
    {
      title: '농심 <b>신라면</b> 5개입 : 스낵365',
      link: 'http://shop1.phinf.naver.net/20260619_264/a.png',
      thumbnail: 'https://search.pstatic.net/common/?type=b150&src=http%3A%2F%2Fshop1.phinf.naver.net%2Fa.png',
      sizeheight: '1000',
      sizewidth: '1000',
    },
    {
      title: '[슈퍼와] 신라면 멀티팩 5개입 : 슈퍼와',
      link: 'https://shop-phinf.pstatic.net/20260601_34/b.png',
      thumbnail: 'https://search.pstatic.net/common/?type=b150&src=b.png',
      sizeheight: '1000',
      sizewidth: '1000',
    },
    { title: '신라면 로제 4개입 x 3개', link: 'https://cdn2.halfclub.com/c.jpg', thumbnail: 'https://search.pstatic.net/sunny/?type=b150&src=c.jpg' },
    { title: '중복 사진', link: 'https://cdn2.halfclub.com/c.jpg', thumbnail: '' },
    { title: '주소 없음' },
  ],
}

afterEach(() => vi.restoreAllMocks())

describe('네이버 API HUB 키', () => {
  it('NAVER_HUB_* 를 우선하고 NAVER_* 이름도 받는다', () => {
    expect(naverHubKeys(keyed())).toEqual({ id: 'hub-id', secret: 'hub-secret' })
    expect(naverHubKeys({ NAVER_CLIENT_ID: 'id', NAVER_CLIENT_SECRET: 'secret' } as Env)).toEqual({ id: 'id', secret: 'secret' })
    expect(naverHubKeys({ NAVER_CLIENT_ID: 'id' } as Env)).toBeNull()
    expect(activeProvider({} as Env)).toBeNull()
    expect(activeProvider({ NAVER_CLIENT_ID: 'id', NAVER_CLIENT_SECRET: 'secret' } as Env)?.id).toBe('naver-api-hub')
  })
})

describe('이미지 검색 결과 변환', () => {
  it('제목의 <b>·엔티티를 걷어낸다', () => {
    expect(plainTitle('<b>비비고</b> 왕교자 &amp; 물만두 &quot;1kg&quot;')).toBe('비비고 왕교자 & 물만두 "1kg"')
  })

  it('쇼핑몰 이름을 떼고, http 사진은 https로, 중복·주소 없는 결과는 뺀다', () => {
    expect(toCandidates(SAMPLE.items, 'naver-api-hub')).toEqual([
      {
        name: '농심 신라면 5개입',
        brand: null,
        image: 'https://shop1.phinf.naver.net/20260619_264/a.png',
        thumbnail: SAMPLE.items[0].thumbnail,
        price: null,
        url: null,
        provider: 'naver-api-hub',
      },
      {
        name: '신라면 멀티팩 5개입',
        brand: null,
        image: 'https://shop-phinf.pstatic.net/20260601_34/b.png',
        thumbnail: SAMPLE.items[1].thumbnail,
        price: null,
        url: null,
        provider: 'naver-api-hub',
      },
      {
        name: '신라면 로제 4개입 x 3개',
        brand: null,
        image: 'https://cdn2.halfclub.com/c.jpg',
        thumbnail: SAMPLE.items[2].thumbnail,
        price: null,
        url: null,
        provider: 'naver-api-hub',
      },
    ])
  })

  it('[브랜드] 표시는 브랜드로 쓴다', () => {
    expect(toCandidates([{ title: '[비비고] 왕교자 1.05kg : 컬리', link: 'https://x.com/a.jpg' }], 'p')[0]).toMatchObject({ name: '왕교자 1.05kg', brand: '비비고' })
  })
})

describe('네이버 API HUB 호출', () => {
  it('API HUB 주소와 인증 헤더로 이미지 검색을 부른다', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(SAMPLE))
    const { items, hasMore } = await naverApiHubProvider.search('신라면', keyed())
    expect(items).toHaveLength(3)
    expect(hasMore).toBe(true)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const u = new URL(url)
    expect(u.origin + u.pathname).toBe('https://naverapihub.apigw.ntruss.com/search/v1/image')
    expect(u.searchParams.get('query')).toBe('신라면')
    expect(u.searchParams.get('start')).toBe('1')
    expect(u.searchParams.get('display')).toBe('12')
    expect(init.headers).toEqual({ 'X-NCP-APIGW-API-KEY-ID': 'hub-id', 'X-NCP-APIGW-API-KEY': 'hub-secret' })
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('page로 다음 쪽을 부르고, 결과 끝이면 hasMore가 false', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ ...SAMPLE, total: 30 }))
    expect((await naverApiHubProvider.search('신라면', keyed(), 2)).hasMore).toBe(true)
    expect(new URL(fetchMock.mock.calls[0][0] as string).searchParams.get('start')).toBe('13')
    expect((await naverApiHubProvider.search('신라면', keyed(), 3)).hasMore).toBe(false)
    expect(new URL(fetchMock.mock.calls[1][0] as string).searchParams.get('start')).toBe('25')
    // 네이버 start 상한(1000)을 넘지 않는다
    await naverApiHubProvider.search('신라면', keyed(), 9999)
    expect(Number(new URL(fetchMock.mock.calls[2][0] as string).searchParams.get('start'))).toBeLessThanOrEqual(1000)
  })

  it('인증 실패·네트워크 오류·이상한 응답은 SearchError', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({ error: { errorCode: 401, message: '요청한 API는 이 Application에서 활성화되어 있지 않습니다.' } }, { status: 401 }),
    )
    await expect(naverApiHubProvider.search('신라면', keyed())).rejects.toThrow(SearchError)

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'))
    await expect(naverApiHubProvider.search('신라면', keyed())).rejects.toThrow(SearchError)

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('<html>oops</html>'))
    await expect(naverApiHubProvider.search('신라면', keyed())).rejects.toThrow(SearchError)
  })
})

describe('GET /api/import/search', () => {
  it('로그인하지 않으면 401, 키가 없으면 501', async () => {
    expect((await call('/api/import/search?q=신라면')).status).toBe(401)
    const member = await memberSession('searcher@test.local')
    const res = await call(`/api/import/search?q=${encodeURIComponent('신라면')}`, { cookie: member })
    expect(res.status).toBe(501)
    expect(((await res.json()) as { error: string }).error).toBe('search_not_configured')
  })
})

describe('검색 결과 하루 캐시', () => {
  const item: ProductCandidate = { name: '신라면', brand: null, image: 'https://x.com/a.jpg', thumbnail: null, price: null, url: null, provider: 'fake' }

  async function setup() {
    const queries: string[] = []
    let fail = false
    const provider: ProductSearchProvider = {
      id: 'fake',
      label: '가짜',
      isEnabled: () => true,
      async search(q, _env, page = 1) {
        queries.push(page === 1 ? q : `${q}:${page}`)
        if (fail) throw new SearchError('down')
        return { items: [item], hasMore: false }
      },
    }
    const cache = await caches.open(`search-test-${crypto.randomUUID()}`)
    const pending: Promise<unknown>[] = []
    const run = async (q: string, page?: number) => {
      const r = await cachedSearch(provider, q, {} as Env, { origin: 'https://tasteguru.test', waitUntil: (p) => pending.push(p), cache, page })
      await Promise.all(pending)
      return r
    }
    return { queries, run, setFail: (v: boolean) => (fail = v) }
  }

  it('검색어 정규화: 공백·대소문자', () => {
    expect(normalizeQuery('  Bibigo   왕교자 ')).toBe('bibigo 왕교자')
    expect(normalizeQuery('가'.repeat(80))).toHaveLength(50)
  })

  it('쪽마다 따로 캐시한다', async () => {
    const { queries, run } = await setup()
    await run('신라면')
    await run('신라면', 2)
    await run('신라면', 2)
    expect(queries).toEqual(['신라면', '신라면:2'])
  })

  it('같은 검색어는 두 번째부터 외부 API를 부르지 않는다', async () => {
    const { queries, run } = await setup()
    expect(await run('신라면')).toEqual({ items: [item], hasMore: false, cached: false })
    expect(await run('  신라면 ')).toEqual({ items: [item], hasMore: false, cached: true })
    expect(queries).toEqual(['신라면'])
    await run('진라면')
    expect(queries).toEqual(['신라면', '진라면'])
  })

  it('검색 실패는 캐시하지 않는다', async () => {
    const { queries, run, setFail } = await setup()
    setFail(true)
    await expect(run('신라면')).rejects.toThrow(SearchError)
    setFail(false)
    expect((await run('신라면')).cached).toBe(false)
    expect(queries).toHaveLength(2)
  })
})

describe('사진 대체 주소', () => {
  it('네이버 phinf 주소는 https pstatic 주소로 바꿔 본다', () => {
    expect(naverPstaticAlternate('https://shop1.phinf.naver.net/20231020_97/a_JPEG/b.jpg')).toBe('https://shop-phinf.pstatic.net/20231020_97/a_JPEG/b.jpg')
    expect(naverPstaticAlternate('http://shopping.phinf.naver.net/main_1/2.jpg')).toBe('https://shopping-phinf.pstatic.net/main_1/2.jpg')
    expect(naverPstaticAlternate('https://cdn2.halfclub.com/c.jpg')).toBeNull()
    expect(naverPstaticAlternate('이상한 주소')).toBeNull()
  })

  it('원본 → 대체 주소 → 미리보기 순서, 중복 없이', () => {
    const thumb = 'https://search.pstatic.net/common/?type=b150&src=x'
    expect(imageCandidates('https://shop1.phinf.naver.net/a.jpg', thumb)).toEqual(['https://shop1.phinf.naver.net/a.jpg', 'https://shop-phinf.pstatic.net/a.jpg', thumb])
    expect(imageCandidates('https://x.com/a.jpg', 'https://x.com/a.jpg')).toEqual(['https://x.com/a.jpg'])
    expect(imageCandidates(null, thumb)).toEqual([thumb])
  })
})
