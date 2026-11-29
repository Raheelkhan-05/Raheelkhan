import { createContext, useContext, useEffect, useRef } from 'react'

export const UIContext = createContext({ toast: () => {}, confirm: async () => true })
export const useUI = () => useContext(UIContext)

/**
 * Warns before the tab is closed or another section is opened while a form
 * has unsaved changes. `guardRef.current` is read by the admin shell.
 */
export const GuardContext = createContext({ current: false })

export function useDirtyGuard(dirty) {
  const guardRef = useContext(GuardContext)
  const latest = useRef(dirty)
  useEffect(() => {
    latest.current = dirty
    guardRef.current = dirty
    const onBeforeUnload = (e) => {
      if (latest.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      guardRef.current = false
    }
  }, [dirty, guardRef])
}

/** Remembers files uploaded during an edit, so abandoned uploads can be cleaned up. */
export function useUploadTracker(removeFn) {
  const uploaded = useRef(new Set())
  return {
    track: (path) => uploaded.current.add(path),
    /** Delete every tracked upload except `keep`, plus any `extra` paths. */
    async cleanup(keep, extra = []) {
      const doomed = [...uploaded.current].filter((p) => p !== keep).concat(extra.filter(Boolean))
      uploaded.current.clear()
      if (doomed.length) await removeFn(doomed)
    },
  }
}
