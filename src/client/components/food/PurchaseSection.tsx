import { useMutation, useQueryClient } from '@tanstack/react-query'
import { askConfirm, toast } from '@/client/components/Overlays'
import { ExternalLink, Pencil, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { cn } from '@/client/lib/cn'
import { Button } from '@/client/components/ui/button'
import { Card, CardTitle } from '@/client/components/ui/card'
import { Input } from '@/client/components/ui/input'
import { api, HttpError, queryKeys, usePurchasePlaces } from '@/client/lib/api'
import { won } from '@/client/lib/format'
import { PURCHASE_NOTE_MAX, VOLUME_MAX, placeLink, validatePurchaseInput, type FoodDetail, type PurchaseView } from '@/shared/food'

interface PurchaseFormValues {
  purchasedOn: string
  place: string
  volume: string
  quantity: string
  price: string
  note: string
}

/** 기기 시간 기준 오늘에서 daysAgo일 전 (YYYY-MM-DD) */
const localDate = (daysAgo = 0) => {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}
const today = () => localDate(0)

const digits = (v: string) => v.replace(/[^\d]/g, '')
/** 가격 칸 표시: 11480 → 11,480 */
const withCommas = (v: string) => (digits(v) ? Number(digits(v)).toLocaleString('ko-KR') : '')

const quickChip = 'inline-flex min-h-9 shrink-0 items-center rounded-full border-2 border-line px-3 text-sm font-medium'

/** 입력칸 아래 빠른 선택 칩 */
function QuickChips({ label, options, value, onPick }: { label: string; options: { value: string; label: string }[]; value: string; onPick: (v: string) => void }) {
  if (!options.length) return null
  return (
    <div role="group" aria-label={label} className="scroll-row flex gap-1.5 overflow-x-auto pt-1">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onPick(o.value)} className={cn(quickChip, value === o.value ? 'bg-primary' : 'bg-surface')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

const toBody = (v: PurchaseFormValues) => ({
  purchasedOn: v.purchasedOn,
  place: v.place.trim() || null,
  volume: v.volume.trim() || null,
  quantity: digits(v.quantity) ? Number(digits(v.quantity)) : null,
  price: digits(v.price) ? Number(digits(v.price)) : null,
  note: v.note.trim() || null,
})

/** 2026-12-07 → 2026. 12. 7. */
const fullDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric' })

/** 링크는 사이트 이름만 짧게 보여 준다 */
function placeLabel(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function PurchaseForm({ foodId, initial, last, onDone }: { foodId: string; initial?: PurchaseView; last?: PurchaseView; onDone: () => void }) {
  const qc = useQueryClient()
  const [v, setV] = useState<PurchaseFormValues>(() => ({
    purchasedOn: initial?.purchasedOn ?? today(),
    place: initial?.place ?? '',
    // 새로 적을 때는 이 음식의 지난 구입 용량을 미리 채운다
    volume: initial ? (initial.volume ?? '') : (last?.volume ?? ''),
    quantity: initial ? (initial.quantity != null ? String(initial.quantity) : '') : '1',
    price: initial?.price != null ? withCommas(String(initial.price)) : '',
    note: initial?.note ?? '',
  }))
  const [error, setError] = useState<string | null>(null)
  const set = (key: keyof PurchaseFormValues) => (e: React.ChangeEvent<HTMLInputElement>) => setV((prev) => ({ ...prev, [key]: e.target.value }))
  const idp = initial ? `purchase-${initial.id}` : 'purchase-new'
  const places = usePurchasePlaces()

  const save = useMutation({
    mutationFn: async () => {
      const body = toBody(v)
      const check = validatePurchaseInput(body)
      if (!check.ok) throw new Error(check.message)
      return initial
        ? api(`/api/foods/${foodId}/purchases/${initial.id}`, { method: 'PUT', body: JSON.stringify(body) })
        : api(`/api/foods/${foodId}/purchases`, { method: 'POST', body: JSON.stringify(body) })
    },
    onSuccess: () => {
      toast(initial ? '구입 내역을 고쳤어요' : '구입 내역을 적었어요')
      qc.invalidateQueries({ queryKey: queryKeys.food(foodId) })
      qc.invalidateQueries({ queryKey: queryKeys.purchasePlaces })
      onDone()
    },
    onError: (e) => setError(e instanceof HttpError || e instanceof Error ? e.message : '저장하지 못했어요.'),
  })
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    save.mutate()
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3 rounded-xl border-2 border-line bg-surface-2 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${idp}-date`} className="block font-semibold">
            구입일 <span className="text-danger">*</span>
          </label>
          <Input id={`${idp}-date`} type="date" value={v.purchasedOn} onChange={set('purchasedOn')} required max={today()} />
          <QuickChips
            label="구입일 빠른 선택"
            value={v.purchasedOn}
            onPick={(d) => setV((prev) => ({ ...prev, purchasedOn: d }))}
            options={[
              { value: localDate(0), label: '오늘' },
              { value: localDate(1), label: '어제' },
              { value: localDate(2), label: '그저께' },
            ]}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${idp}-place`} className="block font-semibold">
            구입처 <span className="text-danger">*</span>
          </label>
          <Input id={`${idp}-place`} required value={v.place} onChange={set('place')} placeholder="예: 쿠팡 또는 https://…" />
          <QuickChips
            label="자주 쓴 구입처"
            value={v.place}
            onPick={(pl) => setV((prev) => ({ ...prev, place: pl }))}
            options={(places.data ?? []).map((pl) => ({ value: pl, label: pl }))}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${idp}-volume`} className="block font-semibold">
            용량 <span className="text-danger">*</span>
          </label>
          <Input id={`${idp}-volume`} required value={v.volume} onChange={set('volume')} maxLength={VOLUME_MAX} placeholder="예: 1.05kg" />
        </div>
        <div className="grid grid-cols-[5rem_1fr] gap-3">
          <div className="space-y-1">
            <label htmlFor={`${idp}-qty`} className="block font-semibold">
              갯수 <span className="text-danger">*</span>
            </label>
            <Input id={`${idp}-qty`} required value={v.quantity} onChange={set('quantity')} inputMode="numeric" placeholder="예: 1" />
          </div>
          <div className="space-y-1">
            <label htmlFor={`${idp}-price`} className="block font-semibold">
              가격 <span className="text-danger">*</span> <span className="font-normal text-sm text-muted">(낸 돈 전체)</span>
            </label>
            <div className="flex items-center gap-2">
              <Input
                id={`${idp}-price`}
                required
                value={v.price}
                onChange={(e) => setV((prev) => ({ ...prev, price: withCommas(e.target.value) }))}
                inputMode="numeric"
                placeholder="예: 11,480"
              />
              <span>원</span>
            </div>
          </div>
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${idp}-note`} className="block font-semibold">
          비고
        </label>
        <Input id={`${idp}-note`} value={v.note} onChange={set('note')} maxLength={PURCHASE_NOTE_MAX} placeholder="예: 로켓프레시 할인, 1+1 행사" />
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={save.isPending}>
          {save.isPending ? '저장하는 중…' : initial ? '수정 저장' : '구입 내역 저장'}
        </Button>
        <Button size="sm" variant="secondary" onClick={onDone}>
          취소
        </Button>
      </div>
    </form>
  )
}

function PurchaseItem({ foodId, p, onEdit }: { foodId: string; p: PurchaseView; onEdit: () => void }) {
  const qc = useQueryClient()
  const remove = useMutation({
    mutationFn: () => api<void>(`/api/foods/${foodId}/purchases/${p.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('구입 내역을 지웠어요')
      qc.invalidateQueries({ queryKey: queryKeys.food(foodId) })
    },
  })
  const link = placeLink(p.place)
  const amount = [p.volume, p.quantity != null ? `${p.quantity}개` : null].filter(Boolean).join(' × ')
  const unit = p.price != null && p.quantity != null && p.quantity > 1 ? Math.round(p.price / p.quantity) : null
  return (
    <li className="space-y-1 py-3">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold">{fullDate(p.purchasedOn)}</span>
        {link ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all">
            {placeLabel(link)} <ExternalLink size={14} aria-hidden />
          </a>
        ) : (
          p.place && <span>{p.place}</span>
        )}
      </p>
      {(amount || p.price != null) && (
        <p className="flex flex-wrap gap-x-3 text-sm">
          {amount && <span>{amount}</span>}
          {p.price != null && (
            <span className="font-semibold">
              {won(p.price)}
              {unit != null && <span className="font-normal text-muted"> (1개 {won(unit)})</span>}
            </span>
          )}
        </p>
      )}
      {p.note && <p className="whitespace-pre-wrap break-words text-sm">{p.note}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted">{p.createdBy ? `${p.createdBy.nickname} 기록` : ''}</span>
        {p.canEdit && (
          <>
            <Button size="sm" variant="ghost" onClick={onEdit}>
              <Pencil size={14} aria-hidden /> 수정
            </Button>
            <Button size="sm" variant="ghost" className="text-danger" disabled={remove.isPending} onClick={async () => (await askConfirm({ title: '이 구입 내역을 지울까요?' })) && remove.mutate()}>
              <Trash2 size={14} aria-hidden /> 지우기
            </Button>
          </>
        )}
      </div>
      {remove.isError && (
        <p role="alert" className="text-sm text-danger">
          {remove.error instanceof HttpError ? remove.error.message : '지우지 못했어요.'}
        </p>
      )}
    </li>
  )
}

export function PurchaseSection({ food }: { food: FoodDetail }) {
  // 'new' = 새로 적는 중, 구입 내역 id = 그 내역 수정 중
  const [editing, setEditing] = useState<string | null>(null)
  const list = food.purchases
  return (
    <Card>
      <CardTitle className="flex items-center gap-2">
        <ShoppingBag size={20} aria-hidden /> 구입 내역 {list.length ? `(${list.length})` : ''}
      </CardTitle>
      {editing === 'new' ? (
        <PurchaseForm foodId={food.id} last={list[0]} onDone={() => setEditing(null)} />
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden /> 구입 내역 추가
        </Button>
      )}
      {list.length ? (
        <ul className="mt-2 divide-y-2 divide-surface-2">
          {list.map((p) =>
            editing === p.id ? (
              <li key={p.id} className="py-3">
                <PurchaseForm foodId={food.id} initial={p} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <PurchaseItem key={p.id} foodId={food.id} p={p} onEdit={() => setEditing(p.id)} />
            ),
          )}
        </ul>
      ) : (
        editing !== 'new' && <p className="mt-3 text-muted">아직 구입 내역이 없어요. 언제·어디서·얼마에 샀는지 적어 두세요.</p>
      )}
    </Card>
  )
}
