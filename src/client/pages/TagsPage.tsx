import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { TAG_BG, TagChip } from '@/client/components/tag/TagChip'
import { Button } from '@/client/components/ui/button'
import { Card, CardTitle } from '@/client/components/ui/card'
import { Input } from '@/client/components/ui/input'
import { api, HttpError, queryKeys, useTags } from '@/client/lib/api'
import { cn } from '@/client/lib/cn'
import { TAG_COLOR_LABEL, TAG_COLORS, TAG_NAME_MAX, type TagColor, type TagItem } from '@/shared/food'

function ColorPicker({ value, onChange, name }: { value: TagColor; onChange: (c: TagColor) => void; name: string }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold">색</legend>
      <div className="flex flex-wrap gap-2">
        {TAG_COLORS.map((c) => (
          <label
            key={c}
            className={cn(
              'relative flex size-9 cursor-pointer items-center justify-center rounded-full border-2 border-line has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
              TAG_BG[c],
              value === c && 'ring-2 ring-line ring-offset-2 ring-offset-surface',
            )}
          >
            <input type="radio" name={name} value={c} checked={value === c} onChange={() => onChange(c)} className="sr-only" />
            {value === c && <span aria-hidden>✓</span>}
            <span className="sr-only">{TAG_COLOR_LABEL[c]}</span>
          </label>
        ))}
      </div>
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
      invalidate()
      setEditing(false)
    },
  })
  const remove = useMutation({
    mutationFn: () => api<void>(`/api/tags/${tag.id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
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
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <Link to={`/?tag=${tag.id}`} className="inline-flex max-w-full no-underline">
          <TagChip tag={tag} className="text-sm" />
        </Link>
        <span className="text-sm whitespace-nowrap text-muted">음식 {tag.foodCount}개</span>
      </span>
      {tag.canEdit && (
        <span className="ml-auto flex shrink-0 gap-1">
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`${tag.name} 태그 고치기`}>
            <Pencil size={16} aria-hidden /> 고치기
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-danger"
            disabled={remove.isPending}
            onClick={() => confirm(tag.foodCount ? `‘${tag.name}’ 태그를 지울까요? 음식 ${tag.foodCount}개에서도 빠져요.` : `‘${tag.name}’ 태그를 지울까요?`) && remove.mutate()}
            aria-label={`${tag.name} 태그 지우기`}
          >
            <Trash2 size={16} aria-hidden /> 지우기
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
    onSuccess: () => {
      invalidate()
      setFormKey((k) => k + 1)
    },
  })

  return (
    <div className="space-y-6">
      <Link to="/" className="inline-flex items-center gap-1 text-sm">
        <ArrowLeft size={16} aria-hidden /> 목록
      </Link>
      <div>
        <h1 className="mb-1 text-2xl">태그 관리</h1>
        <p className="text-muted">태그는 누구나 만들 수 있고, 이름·색 변경과 삭제는 만든 사람과 관리자가 할 수 있어요.</p>
      </div>

      <Card>
        <CardTitle>새 태그</CardTitle>
        <TagForm key={formKey} initial={{ name: '', color: 'mint' }} submitLabel="만들기" onSubmit={(v) => create.mutate(v)} pending={create.isPending} error={create.error} />
        {create.data?.existed && <p className="mt-2 text-sm text-muted" role="status">‘{create.data.name}’ 태그가 이미 있어요.</p>}
      </Card>

      <Card>
        <CardTitle>태그 {tags ? `(${tags.length})` : ''}</CardTitle>
        {isError ? (
          <p className="text-danger">불러오지 못했어요.</p>
        ) : isPending ? (
          <p className="text-muted" role="status">
            불러오는 중…
          </p>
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
