import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { askConfirm, toast } from '@/client/components/Overlays'
import { Badge } from '@/client/components/ui/badge'
import { Button } from '@/client/components/ui/button'
import { Card, CardTitle } from '@/client/components/ui/card'
import { Input } from '@/client/components/ui/input'
import { Menu } from '@/client/components/ui/menu'
import { api, HttpError, queryKeys } from '@/client/lib/api'
import {
  ATTR_EMOJI_MAX,
  ATTR_GUIDE_MAX,
  ATTR_NAME_MAX,
  FOOD_KIND_LABEL,
  type AttributeAdminItem,
  type AttributeInput,
  type FoodKind,
} from '@/shared/food'

const KINDS = Object.keys(FOOD_KIND_LABEL) as FoodKind[]
const kindsLabel = (kinds: FoodKind[] | null) => (kinds ? `${kinds.map((k) => FOOD_KIND_LABEL[k]).join('·')}만` : null)
const errorText = (e: unknown, fallback: string) => (e instanceof HttpError ? e.message : fallback)

function AttributeForm({ initial, pending, error, onSave, onCancel }: { initial?: AttributeAdminItem; pending: boolean; error: string | null; onSave: (v: AttributeInput) => void; onCancel: () => void }) {
  const id = useId()
  const [name, setName] = useState(initial?.name ?? '')
  const [emoji, setEmoji] = useState(initial?.emoji ?? '')
  const [guide, setGuide] = useState(initial?.guide ?? '')
  const [kinds, setKinds] = useState<FoodKind[]>(initial?.kinds ?? KINDS)
  const toggle = (k: FoodKind) => setKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k]))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSave({ name, emoji, guide: guide.trim() || null, kinds: kinds.length === KINDS.length ? null : kinds })
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border-2 border-line bg-surface p-3">
      <div className="grid grid-cols-[4.5rem_1fr] gap-2">
        <div className="space-y-1">
          <label htmlFor={`${id}-emoji`} className="block text-sm font-semibold">
            아이콘
          </label>
          <Input id={`${id}-emoji`} value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={ATTR_EMOJI_MAX} placeholder="🍜" className="text-center" />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-name`} className="block text-sm font-semibold">
            이름
          </label>
          <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} maxLength={ATTR_NAME_MAX} placeholder="예: 바삭함" />
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-guide`} className="block text-sm font-semibold">
          기준 설명 <span className="font-normal text-muted">(선택)</span>
        </label>
        <textarea
          id={`${id}-guide`}
          value={guide}
          onChange={(e) => setGuide(e.target.value)}
          maxLength={ATTR_GUIDE_MAX}
          rows={2}
          placeholder="예: 1 진라면 순한맛 · 3 신라면 · 5 불닭볶음면"
          className="w-full rounded-xl border-2 border-line bg-surface p-3 text-ink placeholder:text-muted"
        />
        <p className="text-xs text-muted">우리 집에서 먹어 본 음식으로 적으면 가족끼리 점수 기준이 잘 맞아요. ‘0 …’로 시작하면 평가할 때 ⓘ를 눌러야 보여요.</p>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">평가할 음식 종류</legend>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <label key={k} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 border-line bg-surface px-3 has-[:checked]:bg-mint">
              <input type="checkbox" checked={kinds.includes(k)} onChange={() => toggle(k)} className="size-5 accent-current" />
              {FOOD_KIND_LABEL[k]}
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending || !name.trim() || !emoji.trim() || !kinds.length}>
          {pending ? '저장하는 중…' : '저장'}
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={onCancel}>
          취소
        </Button>
      </div>
    </form>
  )
}

/** 관리자: 맛 항목 추가·고치기·순서·숨기기 */
export function AttributesCard() {
  const qc = useQueryClient()
  const list = useQuery({ queryKey: queryKeys.adminAttributes, queryFn: () => api<AttributeAdminItem[]>('/api/admin/attributes') })
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: queryKeys.adminAttributes })
    // 평가 폼·맛 프로필·비교 표가 바뀐 항목으로 다시 그려지게
    qc.invalidateQueries({ queryKey: queryKeys.attributes })
    qc.invalidateQueries({ queryKey: ['food'] })
    qc.invalidateQueries({ queryKey: ['comparison'] })
  }
  const save = useMutation({
    mutationFn: ({ id, body }: { id?: string; body: Partial<AttributeInput> & { active?: boolean } }) =>
      id ? api(`/api/admin/attributes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }) : api('/api/admin/attributes', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (_d, v) => {
      toast(v.body.active === false ? '항목을 숨겼어요' : v.body.active === true ? '항목을 다시 써요' : v.id ? '항목을 고쳤어요' : '항목을 추가했어요')
      setEditing(null)
      refresh()
    },
  })
  const reorder = useMutation({
    mutationFn: (ids: string[]) => api<AttributeAdminItem[]>('/api/admin/attributes/order', { method: 'PUT', body: JSON.stringify({ ids }) }),
    onMutate: (ids) => qc.setQueryData<AttributeAdminItem[]>(queryKeys.adminAttributes, (d) => d && ids.map((id) => d.find((a) => a.id === id)!)),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (id: string) => api<void>(`/api/admin/attributes/${id}`, { method: 'DELETE' }),
    onSuccess: () => toast('항목을 지웠어요'),
    onSettled: refresh,
  })
  const items = list.data ?? []
  const move = (i: number, dir: -1 | 1) => {
    const ids = items.map((a) => a.id)
    ;[ids[i], ids[i + dir]] = [ids[i + dir], ids[i]]
    reorder.mutate(ids)
  }
  const askRemove = async (a: AttributeAdminItem) => {
    if (await askConfirm({ title: `‘${a.name}’ 항목을 지울까요?`, message: '아직 매긴 점수가 없어 지워도 잃는 기록은 없어요.' })) remove.mutate(a.id)
  }
  const listError = reorder.error ?? remove.error ?? (editing ? null : save.error)

  return (
    <Card>
      <CardTitle>맛 항목</CardTitle>
      <p className="mb-4 text-sm text-muted">평가할 때 나오는 맛 강도 항목이에요. 점수가 쌓인 항목은 지우지 않고 숨길 수 있고, 다시 켜면 예전 점수가 그대로 보여요.</p>
      {list.isPending ? (
        <p className="text-muted">불러오는 중…</p>
      ) : list.isError ? (
        <p className="text-danger">맛 항목을 불러오지 못했어요.</p>
      ) : (
        <ul className="divide-y-2 divide-surface-2">
          {items.map((a, i) =>
            editing === a.id ? (
              <li key={a.id} className="py-3">
                <AttributeForm
                  initial={a}
                  pending={save.isPending}
                  error={save.isError ? errorText(save.error, '저장하지 못했어요.') : null}
                  onSave={(body) => save.mutate({ id: a.id, body })}
                  onCancel={() => (setEditing(null), save.reset())}
                />
              </li>
            ) : (
              <li key={a.id} className="flex items-start gap-2 py-3">
                <span className="w-7 shrink-0 pt-0.5 text-center text-xl" aria-hidden>
                  {a.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5">
                    <span className={a.active ? 'font-semibold' : 'font-semibold text-muted line-through'}>{a.name}</span>
                    {!a.active && <Badge>숨김</Badge>}
                    {kindsLabel(a.kinds) && <Badge tone="butter">{kindsLabel(a.kinds)}</Badge>}
                  </p>
                  {a.guide && <p className="text-[max(0.8125rem,13px)] leading-snug text-muted">{a.guide}</p>}
                  <p className="text-xs text-muted">점수 {a.scoreCount}개</p>
                </div>
                <Menu
                  label={`${a.name} 항목 관리`}
                  items={[
                    { label: '고치기', icon: Pencil, onSelect: () => (save.reset(), setEditing(a.id)) },
                    { label: '위로', icon: ArrowUp, disabled: i === 0, onSelect: () => move(i, -1) },
                    { label: '아래로', icon: ArrowDown, disabled: i === items.length - 1, onSelect: () => move(i, 1) },
                    a.active
                      ? { label: '숨기기', icon: EyeOff, onSelect: () => save.mutate({ id: a.id, body: { active: false } }) }
                      : { label: '다시 쓰기', icon: Eye, onSelect: () => save.mutate({ id: a.id, body: { active: true } }) },
                    ...(a.scoreCount === 0 ? [{ label: '지우기', icon: Trash2, danger: true, onSelect: () => askRemove(a) }] : []),
                  ]}
                />
              </li>
            ),
          )}
        </ul>
      )}
      {listError && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errorText(listError, '저장하지 못했어요.')}
        </p>
      )}
      <div className="mt-3">
        {editing === 'new' ? (
          <AttributeForm
            pending={save.isPending}
            error={save.isError ? errorText(save.error, '추가하지 못했어요.') : null}
            onSave={(body) => save.mutate({ body })}
            onCancel={() => (setEditing(null), save.reset())}
          />
        ) : (
          <Button variant="secondary" onClick={() => (save.reset(), setEditing('new'))}>
            <Plus size={18} aria-hidden /> 항목 추가
          </Button>
        )}
      </div>
    </Card>
  )
}
