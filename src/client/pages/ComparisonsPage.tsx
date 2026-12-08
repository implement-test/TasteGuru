import { useMutation, useQueryClient } from '@tanstack/react-query'
import { StackSkeleton } from '@/client/components/Skeleton'
import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { EmptyState } from '@/client/components/EmptyState'
import { FoodImg } from '@/client/components/food/FoodImage'
import { Button } from '@/client/components/ui/button'
import { Card, CardTitle } from '@/client/components/ui/card'
import { Input } from '@/client/components/ui/input'
import { api, HttpError, queryKeys, useComparisons } from '@/client/lib/api'
import { shortDate } from '@/client/lib/format'
import { COMPARISON_DESC_MAX, COMPARISON_TITLE_MAX, type ComparisonSummary } from '@/shared/comparison'

function NewComparisonForm({ onCancel }: { onCancel: () => void }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const create = useMutation({
    mutationFn: () => api<{ id: string }>('/api/comparisons', { method: 'POST', body: JSON.stringify({ title, description }) }),
    onSuccess: ({ id }) => {
      qc.invalidateQueries({ queryKey: queryKeys.comparisons })
      navigate(`/compare/${id}`)
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (title.trim()) create.mutate()
  }
  return (
    <Card>
      <CardTitle>새 묶음</CardTitle>
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1">
          <label htmlFor="cmp-title" className="block font-semibold">
            제목
          </label>
          <Input id="cmp-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={COMPARISON_TITLE_MAX} placeholder="예: 고기 만두 비교" autoFocus />
        </div>
        <div className="space-y-1">
          <label htmlFor="cmp-desc" className="block font-semibold">
            설명 <span className="font-normal text-muted">(선택)</span>
          </label>
          <Input id="cmp-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={COMPARISON_DESC_MAX} placeholder="예: 에어프라이어 180도 12분 기준" />
        </div>
        {create.isError && (
          <p role="alert" className="text-sm text-danger">
            {create.error instanceof HttpError ? create.error.message : '만들지 못했어요.'}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={!title.trim() || create.isPending}>
            {create.isPending ? '만드는 중…' : '만들고 음식 넣기'}
          </Button>
          <Button variant="secondary" onClick={onCancel}>
            취소
          </Button>
        </div>
      </form>
    </Card>
  )
}

function ComparisonCard({ c }: { c: ComparisonSummary }) {
  const thumbs = [...c.thumbnails, null, null, null, null].slice(0, 4)
  return (
    <Link to={`/compare/${c.id}`} className="flex gap-3 rounded-2xl border-2 border-line bg-surface p-3 text-ink no-underline shadow-retro-sm hover:bg-surface-2">
      <div className="grid size-20 shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded-xl border-2 border-line bg-line sm:size-24" aria-hidden>
        {thumbs.map((t, i) => (i < c.itemCount ? <FoodImg key={i} src={t} className="size-full text-base" /> : <div key={i} className="bg-surface-2" />))}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-semibold leading-snug">{c.title}</p>
        {c.description && <p className="line-clamp-2 text-sm text-muted">{c.description}</p>}
        <p className="text-xs text-muted">
          음식 {c.itemCount}개 · {c.createdBy?.nickname ?? '알 수 없음'} · {shortDate(c.updatedAt)}
        </p>
      </div>
    </Link>
  )
}

export function ComparisonsPage() {
  const { data, isPending, isError } = useComparisons()
  const [creating, setCreating] = useState(false)

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="mb-1 text-2xl max-md:sr-only">묶음 비교</h1>
          <p className="text-muted">비슷한 음식을 모아 점수와 맛을 나란히 비교해요.</p>
        </div>
        {!creating && (
          <Button onClick={() => setCreating(true)}>
            <Plus size={18} aria-hidden /> 새 묶음
          </Button>
        )}
      </div>

      {creating && <NewComparisonForm onCancel={() => setCreating(false)} />}

      {isError ? (
        <p className="text-danger">불러오지 못했어요.</p>
      ) : isPending ? (
        <StackSkeleton count={3} />
      ) : data.length ? (
        <ul className="space-y-3">
          {data.map((c) => (
            <li key={c.id}>
              <ComparisonCard c={c} />
            </li>
          ))}
        </ul>
      ) : (
        !creating && (
          <EmptyState emoji="⚖️" title="아직 묶음이 없어요">
            <p className="mb-4">‘고기 만두 비교’처럼 주제를 정해 여러 음식을 나란히 비교해 보세요.</p>
            <Button onClick={() => setCreating(true)}>
              <Plus size={18} aria-hidden /> 첫 묶음 만들기
            </Button>
          </EmptyState>
        )
      )}
    </div>
  )
}
