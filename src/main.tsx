import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { DemoLogin } from './components/DemoLogin.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {new URLSearchParams(window.location.search).get('demo') === 'login' ? <DemoLogin /> : <App />}
  </StrictMode>,
)
