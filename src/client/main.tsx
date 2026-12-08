import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { AppShell } from './components/AppShell'
import { RequireAdmin, RequireAuth } from './components/RequireAuth'
import { AdminPage } from './pages/AdminPage'
import { ChangelogPage } from './pages/ChangelogPage'
import { ComparisonDetailPage } from './pages/ComparisonDetailPage'
import { ComparisonsPage } from './pages/ComparisonsPage'
import { FoodDetailPage } from './pages/FoodDetailPage'
import { FoodEditPage } from './pages/FoodEditPage'
import { FoodNewPage } from './pages/FoodNewPage'
import { HomePage } from './pages/HomePage'
import { InvitePage } from './pages/InvitePage'
import { LoginPage } from './pages/LoginPage'
import { MyRatingsPage } from './pages/MyRatingsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SettingsPage } from './pages/SettingsPage'
import { TagsPage } from './pages/TagsPage'
import './styles.css'

const queryClient = new QueryClient({ // 앱으로 돌아오면 다시 불러와 가족이 남긴 새 평가를 보여 준다 (30초 안에 다시 돌아오면 생략)
  defaultOptions: { queries: { refetchOnWindowFocus: true, staleTime: 30_000 } }, })

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/invite/:token', element: <InvitePage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'foods/new', element: <FoodNewPage />, handle: { title: '음식 추가' } },
          { path: 'foods/:id', element: <FoodDetailPage />, handle: { title: '음식', back: '/' } },
          { path: 'foods/:id/edit', element: <FoodEditPage />, handle: { title: '음식 정보 수정', back: '/' } },
          { path: 'compare', element: <ComparisonsPage />, handle: { title: '묶음 비교' } },
          { path: 'compare/:id', element: <ComparisonDetailPage />, handle: { title: '묶음 비교', back: '/compare' } },
          { path: 'my-ratings', element: <MyRatingsPage />, handle: { title: '내 평가' } },
          { path: 'tags', element: <TagsPage />, handle: { title: '태그 관리', back: '/' } },
          { path: 'settings', element: <SettingsPage />, handle: { title: '설정' } },
          { path: 'changelog', element: <ChangelogPage />, handle: { title: '업데이트 내역', back: '/settings' } },
          { element: <RequireAdmin />, children: [{ path: 'admin', element: <AdminPage />, handle: { title: '멤버·초대 관리', back: '/settings' } }] },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
