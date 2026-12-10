import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Download, LogOut } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '@/client/components/ui/button'
import { Card, CardTitle } from '@/client/components/ui/card'
import { Input } from '@/client/components/ui/input'
import { Segmented } from '@/client/components/ui/segmented'
import { api, HttpError, queryKeys, useMe } from '@/client/lib/api'
import { signOut as signOutRequest } from '@/client/lib/auth-client'
import { usePrefs, type FontSize, type Theme } from '@/client/lib/prefs'
import { NICKNAME_MAX, normalizeNickname, type Me } from '@/shared/types'

function NicknameForm({ me }: { me: Me }) {
  const qc = useQueryClient()
  const [value, setValue] = useState(me.nickname)
  const save = useMutation({
    mutationFn: (nickname: string) => api<Me>('/api/me', { method: 'PATCH', body: JSON.stringify({ nickname }) }),
    onSuccess: (data) => qc.setQueryData(queryKeys.me, data),
  })
  const valid = normalizeNickname(value) !== null
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (valid) save.mutate(value)
  }
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <label htmlFor="nickname" className="block font-semibold">
        닉네임
      </label>
      <div className="flex gap-2">
        <Input id="nickname" value={value} maxLength={NICKNAME_MAX} onChange={(e) => setValue(e.target.value)} aria-describedby="nickname-help" />
        <Button type="submit" disabled={!valid || save.isPending || value.trim() === me.nickname}>
          저장
        </Button>
      </div>
      <p id="nickname-help" className="text-sm text-muted" aria-live="polite">
        {save.isError
          ? save.error instanceof HttpError
            ? save.error.message
            : '저장하지 못했어요.'
          : save.isSuccess
            ? '저장했어요.'
            : `그룹원에게 보이는 이름이에요. 1~${NICKNAME_MAX}자.`}
      </p>
    </form>
  )
}

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: '시스템' },
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
]

const FONT_SIZES: { value: FontSize; label: string }[] = [
  { value: '1', label: '1단계 · 작게' },
  { value: '2', label: '2단계 · 조금 작게' },
  { value: '3', label: '3단계 · 보통' },
  { value: '4', label: '4단계 · 조금 크게' },
  { value: '5', label: '5단계 · 크게' },
]

export function SettingsPage() {
  const { data: me } = useMe()
  const prefs = usePrefs()
  const qc = useQueryClient()

  const signOut = async () => {
    await signOutRequest()
    qc.setQueryData(queryKeys.me, null)
  }

  return (
    <>
      <h1 className="mb-6 text-2xl max-md:sr-only">설정</h1>
      <div className="space-y-6">
        <Card>
          <CardTitle>프로필</CardTitle>
          {me && <NicknameForm me={me} />}
          {me && <p className="mt-3 text-sm text-muted">로그인 계정: {me.email}</p>}
        </Card>

        <Card className="space-y-5">
          <CardTitle className="mb-0">화면</CardTitle>
          <Segmented legend="테마" value={prefs.theme} options={THEMES} onChange={prefs.setTheme} />
          <div>
            <label htmlFor="font-size" className="mb-2 block font-semibold">
              글자 크기
            </label>
            <select
              id="font-size"
              value={prefs.fontSize}
              onChange={(e) => prefs.setFontSize(e.target.value as FontSize)}
              className="min-h-11 w-full rounded-xl border-2 border-line bg-surface px-3 text-base text-ink"
            >
              {FONT_SIZES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <p className="rounded-xl bg-surface-2 p-3 text-muted">미리보기: 바삭한 군만두, 짠맛 3 · 매운맛 1</p>
          <p className="text-sm text-muted">화면 설정은 이 기기에만 저장돼요.</p>
        </Card>

        <Card>
          <CardTitle>데이터 내보내기</CardTitle>
          <p className="mb-3 text-sm text-muted">내가 평가한 음식과 점수·메모를 엑셀에서 열 수 있는 파일로 내려받아요.</p>
          <Button variant="secondary" asChild>
            <a href="/api/export/my-ratings.csv" download>
              <Download size={18} aria-hidden /> 내 평가 CSV 내려받기
            </a>
          </Button>
          {me?.role === 'admin' && <p className="mt-3 text-sm text-muted">전체 데이터 JSON과 자동 백업은 관리 화면에 있어요.</p>}
        </Card>

        <Card className="p-2">
          <Link to="/tags" className="flex min-h-12 items-center justify-between rounded-xl px-3 text-ink no-underline hover:bg-surface-2">
            <span>태그 관리</span>
            <ChevronRight size={18} aria-hidden className="text-muted" />
          </Link>
          <Link to="/changelog" className="flex min-h-12 items-center justify-between rounded-xl px-3 text-ink no-underline hover:bg-surface-2">
            <span>업데이트 내역</span>
            <span className="flex items-center gap-1 text-sm text-muted">
              v{__APP_VERSION__} <ChevronRight size={18} aria-hidden />
            </span>
          </Link>
          {me?.role === 'admin' && (
            <Link to="/admin" className="flex min-h-12 items-center justify-between rounded-xl px-3 text-ink no-underline hover:bg-surface-2">
              <span>관리자 설정 (멤버·초대·맛 항목·백업)</span>
              <ChevronRight size={18} aria-hidden />
            </Link>
          )}
        </Card>

        <Button variant="danger" onClick={signOut}>
          <LogOut size={18} aria-hidden /> 로그아웃
        </Button>
      </div>
    </>
  )
}
