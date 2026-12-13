import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import { StoreProvider } from './lib/store'
import './styles.css'

// App estático: sem zoom por pinça (toque duplo já é bloqueado via touch-action no CSS)
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false })
}
document.addEventListener('touchmove', (e) => {
  if (e.touches.length > 1 && !(e.target as HTMLElement).closest('.cropper__stage')) e.preventDefault()
}, { passive: false })

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StoreProvider>
      <App />
    </StoreProvider>
  </React.StrictMode>,
)
