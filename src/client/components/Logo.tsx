import { cn } from '@/client/lib/cn'

export function Logo({ className, imgClassName }: { className?: string; imgClassName?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-pixel text-xl leading-none font-bold text-ink', className)}>
      <img src="/icons/logo-header.png" alt="" width={150} height={168} className={cn('h-9 w-auto', imgClassName)} />
      TasteGuru
    </span>
  )
}
