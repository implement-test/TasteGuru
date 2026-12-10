import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Download, Share2 } from 'lucide-react'
import { useState } from 'react'
import { AttributesCard } from '@/client/components/AttributesCard'
import { Badge } from '@/client/components/ui/badge'
import { Button } from '@/client/components/ui/button'
import { Card, CardTitle } from '@/client/components/ui/card'
import { api, HttpError, queryKeys } from '@/client/lib/api'
import type { InviteItem, InviteStatus, MemberItem } from '@/shared/types'

const date = (ms: number) => new Date(ms).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' })

const STATUS: Record<InviteStatus, { label: string; tone: 'mint' | 'lavender' | 'plain' }> = {
  active: { label: '사용 가능', tone: 'mint' },
  used: { label: '사용됨', tone: 'lavender' },
  expired: { label: '만료', tone: 'plain' },
}

const kb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`)

function BackupCard() {
  const qc = useQueryClient()
  const backups = useQuery({ queryKey: queryKeys.backups, queryFn: () => api<{ key: string; size: number; uploaded: number }[]>('/api/admin/backups') })
  const run = useMutation({
    mutationFn: () => api<{ key: string }>('/api/admin/backups', { method: 'POST' }),
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.backups }),
  })
  return (
    <Card>
      <CardTitle>백업</CardTitle>
      <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-muted">
        <li>매주 월요일 새벽 3시에 전체 데이터를 자동으로 백업해요 (최근 12주 보관).</li>
        <li>최근 30일 안의 실수는 Cloudflare D1 시점 복구(Time Travel)로 되돌릴 수 있어요.</li>
        <li>사진 파일은 백업에 넣지 않아요 (저장소에 그대로 있어요).</li>
      </ul>
      <div className="mb-4 flex flex-wrap gap-2">
        <Button variant="secondary" asChild>
          <a href="/api/admin/export.json" download>
            <Download size={18} aria-hidden /> 전체 데이터 JSON 내려받기
          </a>
        </Button>
        <Button variant="secondary" onClick={() => run.mutate()} disabled={run.isPending}>
          {run.isPending ? '백업하는 중…' : '지금 백업하기'}
        </Button>
      </div>
      {run.isError && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {run.error instanceof HttpError ? run.error.message : '백업하지 못했어요.'}
        </p>
      )}
      {run.isSuccess && (
        <p role="status" className="mb-2 text-sm">
          백업했어요.
        </p>
      )}
      <h3 className="mb-1 text-base">저장된 백업</h3>
      {backups.isPending ? (
        <p className="text-sm text-muted">불러오는 중…</p>
      ) : backups.data?.length ? (
        <ul className="divide-y-2 divide-surface-2 text-sm">
          {backups.data.map((b) => {
            const name = b.key.replace(/^backups\//, '')
            return (
              <li key={b.key} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className="text-muted">{kb(b.size)}</span>
                <a href={`/api/admin/backups/${name}`} download className="inline-flex min-h-9 items-center gap-1">
                  <Download size={16} aria-hidden /> 받기<span className="sr-only"> {name}</span>
                </a>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">아직 저장된 백업이 없어요.</p>
      )}
    </Card>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }}
    >
      {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      {copied ? '복사됨' : '복사'}
    </Button>
  )
}

function NewInvite({ invite }: { invite: InviteItem }) {
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator
  return (
    <div className="mt-4 rounded-xl border-2 border-line bg-butter p-4" role="status">
      <p className="mb-2 font-semibold">새 초대 링크를 만들었어요</p>
      <p className="mb-3 rounded-lg bg-surface p-2 font-mono text-sm break-all">{invite.url}</p>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={invite.url} />
        {canShare && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigator.share({ title: 'TasteGuru 초대', text: 'TasteGuru에 초대할게요!', url: invite.url }).catch(() => {})}
          >
            <Share2 size={16} aria-hidden /> 공유
          </Button>
        )}
      </div>
      <p className="mt-2 text-sm">{date(invite.expiresAt)}까지 한 명만 쓸 수 있어요.</p>
    </div>
  )
}

export function AdminPage() {
  const qc = useQueryClient()
  const members = useQuery({ queryKey: queryKeys.members, queryFn: () => api<MemberItem[]>('/api/admin/members') })
  const invites = useQuery({ queryKey: queryKeys.invites, queryFn: () => api<InviteItem[]>('/api/admin/invites') })
  const create = useMutation({
    mutationFn: () => api<InviteItem>('/api/admin/invites', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.invites }),
  })
  const revoke = useMutation({
    mutationFn: (token: string) => api<void>(`/api/admin/invites/${token}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.invites }),
  })

  return (
    <>
      <h1 className="mb-6 text-2xl max-md:sr-only">관리자 설정</h1>
      <div className="space-y-6">
        <Card>
          <CardTitle>초대 링크</CardTitle>
          <p className="mb-4 text-muted">링크 하나로 한 명이 가입할 수 있어요. 7일이 지나면 만료돼요.</p>
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            초대 링크 만들기
          </Button>
          {create.data && <NewInvite invite={create.data} />}
          {create.isError && <p className="mt-2 text-danger">초대 링크를 만들지 못했어요.</p>}

          <h3 className="mt-6 mb-2 text-base">최근 초대</h3>
          {invites.isPending ? (
            <p className="text-muted">불러오는 중…</p>
          ) : !invites.data?.length ? (
            <p className="text-muted">아직 만든 초대 링크가 없어요.</p>
          ) : (
            <ul className="divide-y-2 divide-surface-2">
              {invites.data.map((inv) => (
                <li key={inv.token} className="flex flex-wrap items-center gap-2 py-3">
                  <Badge tone={STATUS[inv.status].tone}>{STATUS[inv.status].label}</Badge>
                  <span className="text-sm text-muted">
                    {date(inv.createdAt)} 생성
                    {inv.status === 'used' && inv.usedBy ? ` · ${inv.usedBy}님 가입` : ` · ${date(inv.expiresAt)} 만료`}
                  </span>
                  {inv.status === 'active' && (
                    <span className="ml-auto flex gap-2">
                      <CopyButton text={inv.url} />
                      <Button size="sm" variant="danger" disabled={revoke.isPending} onClick={() => revoke.mutate(inv.token)}>
                        취소
                      </Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <AttributesCard />

        <BackupCard />

        <Card>
          <CardTitle>멤버 {members.data ? `(${members.data.length})` : ''}</CardTitle>
          <ul className="divide-y-2 divide-surface-2">
            {members.data?.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                {m.image ? (
                  <img src={m.image} alt="" width={40} height={40} className="rounded-full border-2 border-line" referrerPolicy="no-referrer" />
                ) : (
                  <span className="flex size-10 items-center justify-center rounded-full border-2 border-line bg-mint" aria-hidden>
                    🙂
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{m.nickname}</p>
                  <p className="truncate text-sm text-muted">{m.email}</p>
                </div>
                <div className="text-right">
                  <Badge tone={m.role === 'admin' ? 'pink' : 'plain'}>{m.role === 'admin' ? '관리자' : '멤버'}</Badge>
                  <p className="mt-1 text-xs text-muted">{date(m.createdAt)} 가입</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
