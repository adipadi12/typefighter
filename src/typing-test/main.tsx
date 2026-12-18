import './typing-test.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { TypingTest } from './TypingTest'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TypingTest />
  </StrictMode>,
)
