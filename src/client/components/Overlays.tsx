import { CheckCircle2 } from 'lucide-react'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Button } from '@/client/components/ui/button'
import { cn } from '@/client/lib/cn'

/*
 * 앱 스타일 확인 창과 짧은 알림(토스트).
 * 브라우저 기본 confirm()은 홈 화면 앱에서 주소가 찍힌 회색 창으로 떠서 대신 쓴다.
 */

interface ConfirmRequest {
  title: string
  message?: string
  confirmLabel?: string
  danger?: boolean
  resolve: (ok: boolean) => void
}
interface ToastItem {
  id: number
  message: string
}
interface State {
  confirm: ConfirmRequest | null
  toasts: ToastItem[]
}

let state: State = { confirm: null, toasts: [] }
const subs = new Set<() => void>()
const set = (next: Partial<State>) => {
  state = { ...state, ...next }
  subs.forEach((f) => f())
}
const subscribe = (f: () => void) => {
  subs.add(f)
  return () => subs.delete(f)
}

/** 확인 창을 띄우고 '지우기'를 누르면 true */
export function askConfirm(opts: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  state.confirm?.resolve(false)
  return new Promise((resolve) => set({ confirm: { danger: true, confirmLabel: '지우기', ...opts, resolve } }))
}

let nextId = 1
/** 화면 아래에 잠깐 보이는 알림 */
export function toast(message: string) {
  const id = nextId++
  set({ toasts: [...state.toasts.slice(-2), { id, message }] })
  setTimeout(() => set({ toasts: state.toasts.filter((t) => t.id !== id) }), 3000)
}

function ConfirmSheet({ req }: { req: ConfirmRequest }) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const close = (ok: boolean) => {
    req.resolve(ok)
    set({ confirm: null })
  }
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close(false)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      prevFocus?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req])
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 md:items-center" onClick={() => close(false)}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={req.message ? 'confirm-message' : undefined}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-2xl border-2 border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-retro md:rounded-2xl"
      >
        <p id="confirm-title" className="text-lg font-bold">
          {req.title}
        </p>
        {req.message && (
          <p id="confirm-message" className="mt-1 text-muted">
            {req.message}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button ref={cancelRef} variant="secondary" onClick={() => close(false)}>
            취소
          </Button>
          <Button variant={req.danger ? 'danger' : 'primary'} onClick={() => close(true)}>
            {req.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

export function Overlays() {
  const s = useSyncExternalStore(subscribe, () => state)
  return (
    <>
      {s.confirm && <ConfirmSheet req={s.confirm} />}
      <div className="sticky-above-nav pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        {s.toasts.map((t) => (
          <p key={t.id} className={cn('flex items-center gap-2 rounded-full border-2 border-line bg-ink px-4 py-2 text-sm font-semibold text-bg shadow-retro-sm')}>
            <CheckCircle2 size={18} aria-hidden />
            {t.message}
          </p>
        ))}
      </div>
    </>
  )
}
