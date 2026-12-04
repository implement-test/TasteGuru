import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import { Button } from '@/client/components/ui/button'
import { Input } from '@/client/components/ui/input'
import { api, HttpError, queryKeys, useTags } from '@/client/lib/api'
import { MAX_TAGS_PER_FOOD, TAG_NAME_MAX, type TagItem } from '@/shared/food'
import { TagToggle } from './TagChip'

/** 태그 고르기: 있는 태그를 켜고 끄고, 없으면 바로 만들어 붙인다 */
export function TagPicker({ value, onChange, legend = '태그' }: { value: string[]; onChange: (ids: string[]) => void; legend?: string }) {
  const qc = useQueryClient()
  const { data: tags, isPending } = useTags()
  const [name, setName] = useState('')
  const inputId = useId()
  const full = value.length >= MAX_TAGS_PER_FOOD

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : full ? value : [...value, id])

  const create = useMutation({
    mutationFn: (n: string) => api<TagItem>('/api/tags', { method: 'POST', body: JSON.stringify({ name: n }) }),
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: queryKeys.tags })
      if (!value.includes(t.id) && !full) onChange([...value, t.id])
      setName('')
    },
  })
  const add = () => {
    if (name.trim()) create.mutate(name.trim())
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // 한글 조합 중 Enter는 무시 (조합 확정용)
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      add()
    }
  }

  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-semibold">
        {legend} <span className="font-normal text-muted">({value.length}/{MAX_TAGS_PER_FOOD})</span>
      </legend>
      {isPending ? (
        <p className="text-sm text-muted">태그 불러오는 중…</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {tags?.map((t) => (
            <TagToggle key={t.id} tag={t} pressed={value.includes(t.id)} disabled={full && !value.includes(t.id)} onClick={() => toggle(t.id)} />
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          새 태그 이름
        </label>
        <Input id={inputId} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={onKeyDown} maxLength={TAG_NAME_MAX} placeholder="새 태그 (예: 만두)" className="min-h-9" />
        <Button size="sm" variant="secondary" onClick={add} disabled={!name.trim() || create.isPending || full}>
          <Plus size={16} aria-hidden /> 추가
        </Button>
      </div>
      {create.isError && (
        <p role="alert" className="text-sm text-danger">
          {create.error instanceof HttpError ? create.error.message : '태그를 만들지 못했어요.'}
        </p>
      )}
    </fieldset>
  )
}
