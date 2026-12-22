import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { BootSurvey } from './components/BootSurvey'

createRoot(document.getElementById('root')!).render(
  <>
    <BootSurvey />
    <StrictMode>
      <App />
    </StrictMode>
  </>,
)
