// In-app notifications for the approval flow: an administrator's request reaches the approver's bell, and the
// approver's decision reaches the administrator's bell. Kept in this browser (and shared across its tabs) for the prototype.

import { useSyncExternalStore } from 'react'

const KEY = 'coptech.notifications.v1'
const MAX_KEPT = 60

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (Array.isArray(saved)) return saved
  } catch { /* none saved */ }
  return []
}

let state = read()
const listeners = new Set()
const emit = () => listeners.forEach((listener) => listener())
function write(next) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* storage unavailable */ }
  emit()
}

// Another tab (for example the approver signed in beside the administrator) changed the list.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => { if (event.key === KEY) { state = read(); emit() } })
}

const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

/** Send a notification to everyone with `to` role. Nothing is sent to the role of the person who caused it. */
export function notify({ to, from, title, message, view, tone = 'info' }) {
  if (!to || to === from) return
  write([{ id: makeId(), to, title, message, view, tone, at: new Date().toISOString(), read: false }, ...state].slice(0, MAX_KEPT))
}

export const markRead = (id) => write(state.map((item) => (item.id === id ? { ...item, read: true } : item)))
export const markAllRead = (role) => write(state.map((item) => (item.to === role ? { ...item, read: true } : item)))

const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener) }
export const useNotificationList = () => useSyncExternalStore(subscribe, () => state)

/** "Just now", "5 min ago", "2 h ago", or the date. */
export function timeAgo(iso) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}
