import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { AppRoutes } from './App'
import { wakeGate } from './api/wake'
import { createQueryClient } from './app/queryClient'
import { SessionProvider } from './auth/SessionProvider'
import { ApiWakeNotice } from './components/ApiWakeNotice'
import './styles/global.css'

const queryClient = createQueryClient()
const container = document.getElementById('root')
if (!container) throw new Error('index.html must have a #root element')

if (import.meta.env.PROD) void wakeGate.ready()

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <ApiWakeNotice />
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>,
)
