import { useMutation, useQueryClient } from '@tanstack/react-query'
import { askConfirm, toast } from '@/client/components/Overlays'
import { StackSkeleton } from '@/client/components/Skeleton'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { BackLink } from '@/client/components/BackLink'
import { Link } from 'react-router'
import { TAG_BG, TagChip } from '@/client/components/tag/TagChip'
import { Button } from '@/client/components/ui/button'
import { Card, CardTitle } from '@/client/components/ui/card'
import { Input } from '@/client/components/ui/input'
import { api, HttpError, queryKeys, useTags } from '@/client/lib/api'
import { cn } from '@/client/lib/cn'
import { isHexColor, normalizeHexColor, readableInk, TAG_COLOR_LABEL, TAG_COLORS, TAG_NAME_MAX, type TagColor, type TagItem } from '@/shared/food'

const swatch =
  'relative flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-line has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus'
const selectedRing = 'ring-2 ring-line ring-offset-2 ring-offset-surface'
const RAINBOW = 'conic-gradient(#ff6b6b, #ffd93d, #6bcb77, #4d96ff, #b06bff, #ff6b6b)'

function ColorPicker({ value, onChange, name }: { value: TagColor; onChange: (c: TagColor) => void; name: string }) {
  const { data: tags } = useTags()
  const custom = isHexColor(value) ? value : null
  // 다른 태그에서 직접 고른 색을 다시 쓸 수 있게 (지금 고른 색이 맨 앞)
  const customSwatches = [...new Set([...(custom ? [custom] : []), ...(tags ?? []).map((t) => t.color).filter(isHexColor)])].slice(0, 8)
  const [hexDraft, setHexDraft] = useState(custom ?? '')
  const [hexError, setHexError] = useState(false)
  const pickCustom = (hex: `#${string}`) => {
    onChange(hex)
    setHexDraft(hex)
    setHexError(false)
  }
  const onHexInput = (v: string) => {
    setHexDraft(v)
    const hex = normalizeHexColor(v)
    setHexError(v.trim() !== '' && !hex)
    if (hex) onChange(hex)
  }
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-sm font-semibold">색</legend>
      <div className="flex flex-wrap gap-2">
        {TAG_COLORS.map((c) => (
          <label key={c} className={cn(swatch, TAG_BG[c], 'text-ink', value === c && selectedRing)}>
            <input
              type="radio"
              name={name}
              value={c}
              checked={value === c}
              onChange={() => {
                onChange(c)
                setHexDraft('')
                setHexError(false)
              }}
              className="sr-only"
            />
            {value === c && <span aria-hidden>✓</span>}
            <span className="sr-only">{TAG_COLOR_LABEL[c]}</span>
          </label>
        ))}
        {customSwatches.map((c) => (
          <label key={c} className={cn(swatch, value === c && selectedRing)} style={{ backgroundColor: c, color: readableInk(c) }}>
            <input type="radio" name={name} value={c} checked={value === c} onChange={() => pickCustom(c)} className="sr-only" />
            {value === c && <span aria-hidden>✓</span>}
            <span className="sr-only">직접 고른 색 {c}</span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className={cn(swatch, 'overflow-hidden')} style={{ background: RAINBOW }}>
          {/* 휴대폰에서는 누르면 기본 색 고르기 화면이 열린다 */}
          <input
            type="color"
            value={custom ?? '#ff8a65'}
            onChange={(e) => pickCustom(e.target.value.toLowerCase() as `#${string}`)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            aria-label="색 직접 고르기"
          />
          <span aria-hidden className="flex size-6 items-center justify-center rounded-full border-2 border-line bg-surface text-sm font-bold text-ink">
            +
          </span>
        </label>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={`${name}-hex`} className="text-sm text-muted">
            직접 고르기 또는 색 코드 입력
          </label>
          <Input
            id={`${name}-hex`}
            value={hexDraft}
            onChange={(e) => onHexInput(e.target.value)}
            placeholder="#ff8a65"
            maxLength={7}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            aria-invalid={hexError || undefined}
            aria-describedby={hexError ? `${name}-hex-error` : undefined}
            className="max-w-40 font-mono"
          />
        </div>
      </div>
      {hexError && (
        <p id={`${name}-hex-error`} className="text-sm text-danger">
          #RRGGBB 형식으로 입력해 주세요. 예: #ff8a65
        </p>
      )}
      <p className="text-xs text-muted">어두운 색을 고르면 글자가 자동으로 흰색으로 바뀌어요.</p>
    </fieldset>
  )
}

function useInvalidateTags() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: queryKeys.tags })
    qc.invalidateQueries({ queryKey: queryKeys.foods })
    qc.invalidateQueries({ queryKey: queryKeys.myRatings })
    qc.invalidateQueries({ queryKey: ['food'] })
  }
}

function TagForm({ initial, submitLabel, onSubmit, onCancel, pending, error }: {
  initial: { name: string; color: TagColor }
  submitLabel: string
  onSubmit: (v: { name: string; color: TagColor }) => void
  onCancel?: () => void
  pending: boolean
  error: unknown
}) {
  const [name, setName] = useState(initial.name)
  const [color, setColor] = useState<TagColor>(initial.color)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) onSubmit({ name: name.trim(), color })
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1">
        <label htmlFor={`tag-name-${initial.name || 'new'}`} className="block text-sm font-semibold">
          이름
        </label>
        <Input id={`tag-name-${initial.name || 'new'}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={TAG_NAME_MAX} placeholder="예: 만두" />
      </div>
      <ColorPicker value={color} onChange={setColor} name={`tag-color-${initial.name || 'new'}`} />
      <p className="text-sm">
        미리보기 <TagChip tag={{ name: name.trim() || '태그', color }} />
      </p>
      {error != null && (
        <p role="alert" className="text-sm text-danger">
          {error instanceof HttpError ? error.message : '저장하지 못했어요.'}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!name.trim() || pending}>
          {pending ? '저장하는 중…' : submitLabel}
        </Button>
        {onCancel && (
          <Button size="sm" variant="secondary" onClick={onCancel}>
            취소
          </Button>
        )}
      </div>
    </form>
  )
}

function TagRow({ tag }: { tag: TagItem }) {
  const invalidate = useInvalidateTags()
  const [editing, setEditing] = useState(false)
  const update = useMutation({
    mutationFn: (v: { name: string; color: TagColor }) => api(`/api/tags/${tag.id}`, { method: 'PATCH', body: JSON.stringify(v) }),
    onSuccess: () => {
      toast('태그를 고쳤어요')
      invalidate()
      setEditing(false)
    },
  })
  const remove = useMutation({
    mutationFn: () => api<void>(`/api/tags/${tag.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('태그를 지웠어요')
      invalidate()
    },
  })
  if (editing) {
    return (
      <li className="py-3">
        <TagForm initial={{ name: tag.name, color: tag.color }} submitLabel="저장" onSubmit={(v) => update.mutate(v)} onCancel={() => setEditing(false)} pending={update.isPending} error={update.error} />
      </li>
    )
  }
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-3">
      <span className="flex min-w-0 flex-1 items-center gap-x-2">
        <Link to={`/?tag=${tag.id}`} className="inline-flex min-w-0 no-underline">
          <TagChip tag={tag} className="text-sm" />
        </Link>
        <span className="shrink-0 text-sm whitespace-nowrap text-muted" aria-label={`음식 ${tag.foodCount}개`}>
          {tag.foodCount}개
        </span>
      </span>
      {tag.canEdit && (
        <span className="ml-auto flex shrink-0 gap-0.5">
          <Button size="sm" variant="ghost" className="px-2.5" title="고치기" onClick={() => setEditing(true)} aria-label={`${tag.name} 태그 고치기`}>
            <Pencil size={18} aria-hidden />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="px-2.5 text-danger"
            title="지우기"
            disabled={remove.isPending}
            onClick={async () => (await askConfirm({ title: `‘${tag.name}’ 태그를 지울까요?`, message: tag.foodCount ? `음식 ${tag.foodCount}개에서도 빠져요.` : undefined })) && remove.mutate()}
            aria-label={`${tag.name} 태그 지우기`}
          >
            <Trash2 size={18} aria-hidden />
          </Button>
        </span>
      )}
      {remove.isError && (
        <p role="alert" className="w-full text-sm text-danger">
          {remove.error instanceof HttpError ? remove.error.message : '지우지 못했어요.'}
        </p>
      )}
    </li>
  )
}

export function TagsPage() {
  const { data: tags, isPending, isError } = useTags()
  const invalidate = useInvalidateTags()
  const [formKey, setFormKey] = useState(0)
  const create = useMutation({
    mutationFn: (v: { name: string; color: TagColor }) => api<TagItem & { existed?: boolean }>('/api/tags', { method: 'POST', body: JSON.stringify(v) }),
    onSuccess: (t) => {
      toast(t.existed ? '이미 있는 태그예요' : '태그를 만들었어요')
      invalidate()
      setFormKey((k) => k + 1)
      setCreating(false)
    },
  })
  const [creating, setCreating] = useState(false)

  return (
    <div className="space-y-6">
      <BackLink fallback="/" label="뒤로" />
      <div>
        <h1 className="mb-1 text-2xl max-md:sr-only">태그 관리</h1>
        <p className="text-sm text-muted">태그는 누구나 만들 수 있고, 이름·색 변경과 삭제는 만든 사람과 관리자가 할 수 있어요.</p>
      </div>

      {/* 새 태그 입력 폼은 접어 두고 목록을 먼저 보여 준다 */}
      {creating ? (
        <Card>
          <CardTitle>새 태그</CardTitle>
          <TagForm key={formKey} initial={{ name: '', color: 'mint' }} submitLabel="만들기" onSubmit={(v) => create.mutate(v)} pending={create.isPending} error={create.error} />
          <Button variant="ghost" className="mt-2" onClick={() => setCreating(false)}>
            닫기
          </Button>
        </Card>
      ) : (
        <Button className="w-full sm:w-auto" onClick={() => setCreating(true)}>
          <Plus size={18} aria-hidden /> 새 태그
        </Button>
      )}

      <Card>
        <CardTitle>태그 {tags ? `(${tags.length})` : ''}</CardTitle>
        {isError ? (
          <p className="text-danger">불러오지 못했어요.</p>
        ) : isPending ? (
          <StackSkeleton count={4} className="space-y-2" />
        ) : tags.length ? (
          <ul className="divide-y-2 divide-surface-2">
            {tags.map((t) => (
              <TagRow key={t.id} tag={t} />
            ))}
          </ul>
        ) : (
          <p className="text-muted">아직 태그가 없어요.</p>
        )}
      </Card>
    </div>
  )
}
