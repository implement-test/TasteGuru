import { ArrowLeft } from 'lucide-react'
import { useGoBack } from '@/client/lib/nav'

/** PC 화면용 뒤로 가기 (휴대폰은 상단 바의 뒤로 가기 버튼을 쓴다) */
export function BackLink({ fallback, label }: { fallback: string; label: string }) {
  const goBack = useGoBack(fallback)
  return (
    <button type="button" onClick={goBack} className="hidden min-h-11 items-center gap-1 text-sm text-accent md:inline-flex">
      <ArrowLeft size={16} aria-hidden /> {label}
    </button>
  )
}
