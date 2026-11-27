import { useEffect } from 'react'
import { createPortal } from 'react-dom'

export function Overlay({ children }) {
  return createPortal(children, document.getElementById('cd-overlay-root') || document.body)
}

/** Focus trap, Escape to close, focus restored on close. */
export function useModal(ref, onClose) {
  useEffect(() => {
    const previous = document.activeElement
    const dialog = ref.current
    const focusable = () => [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    ;(focusable()[0] || dialog).focus()
    const onKeyDown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (!items.length) return
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1).focus() }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0].focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}
