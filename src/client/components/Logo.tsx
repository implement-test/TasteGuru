import { cn } from '@/client/lib/cn'

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-pixel text-xl font-bold text-ink', className)}>
      <img src="/icons/logo-96.png" alt="" width={25} height={28} className="h-7 w-auto" />
      TasteGuru
    </span>
  )
}
