import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { TypingTest } from './TypingTest'
import './typing-test.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TypingTest />
  </StrictMode>,
)
