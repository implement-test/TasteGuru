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

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } })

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
          { path: 'foods/new', element: <FoodNewPage /> },
          { path: 'foods/:id', element: <FoodDetailPage /> },
          { path: 'foods/:id/edit', element: <FoodEditPage /> },
          { path: 'compare', element: <ComparisonsPage /> },
          { path: 'compare/:id', element: <ComparisonDetailPage /> },
          { path: 'my-ratings', element: <MyRatingsPage /> },
          { path: 'tags', element: <TagsPage /> },
          { path: 'settings', element: <SettingsPage /> },
          { path: 'changelog', element: <ChangelogPage /> },
          { element: <RequireAdmin />, children: [{ path: 'admin', element: <AdminPage /> }] },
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
