import { useSyncExternalStore } from 'react'

export type AccessibilitySettings = {
  enabled: boolean
  size: 'normal' | 'large' | 'extra'
  theme: 'light' | 'dark' | 'blue'
  spacing: 'normal' | 'wide'
  images: 'show' | 'gray' | 'hide'
}

export const defaultAccessibility: AccessibilitySettings = {
  enabled: false, size: 'normal', theme: 'light', spacing: 'normal', images: 'show',
}
const storageKey = 'ksm-accessibility-v1'
let settings = defaultAccessibility
let listening = false
const listeners = new Set<() => void>()

function readSettings(): AccessibilitySettings {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || 'null')
    return {
      enabled: value?.enabled === true,
      size: ['normal', 'large', 'extra'].includes(value?.size) ? value.size : 'normal',
      theme: ['light', 'dark', 'blue'].includes(value?.theme) ? value.theme : 'light',
      spacing: value?.spacing === 'wide' ? 'wide' : 'normal',
      images: ['show', 'gray', 'hide'].includes(value?.images) ? value.images : 'show',
    }
  } catch {
    return defaultAccessibility
  }
}

function applySettings(next: AccessibilitySettings) {
  settings = next
  const root = document.documentElement
  root.dataset.accessibility = String(next.enabled)
  root.dataset.readingSize = next.size
  root.dataset.readingTheme = next.theme
  root.dataset.readingSpacing = next.spacing
  root.dataset.readingImages = next.images
  listeners.forEach(listener => listener())
}

export function updateAccessibility(next: Partial<AccessibilitySettings>) {
  const updated = { ...settings, ...next }
  applySettings(updated)
  try { localStorage.setItem(storageKey, JSON.stringify(updated)) } catch {
    // Storage may be blocked; the controls still work for the current page.
  }
}

function syncStorage(event: StorageEvent) {
  if (event.key === storageKey || event.key === null) applySettings(readSettings())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!listening) {
    listening = true
    applySettings(readSettings())
    window.addEventListener('storage', syncStorage)
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      window.removeEventListener('storage', syncStorage)
      listening = false
    }
  }
}

// The server and first hydration render use the same snapshot.
export function useAccessibility() {
  return useSyncExternalStore(subscribe, () => settings, () => defaultAccessibility)
}
