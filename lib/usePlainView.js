import { useCallback, useEffect, useState } from 'react'

// "Plain view" removes the 3D stage and its transitions and leaves the same content as a fast,
// text-first page. The choice is remembered in localStorage and mirrored as <html class="plain">
// (set before first paint by the script in pages/_document.js, so there is no flash).

const KEY = 'nrl-plain'
const EVENT = 'nrl-plain-change'

export function readPlain() {
  if (typeof document === 'undefined') return false
  return document.documentElement.classList.contains('plain')
}

export default function usePlainView() {
  const [plain, setPlain] = useState(false)
  useEffect(() => {
    setPlain(readPlain())
    const on = () => setPlain(readPlain())
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [])
  const toggle = useCallback(() => {
    const next = !readPlain()
    document.documentElement.classList.toggle('plain', next)
    try {
      localStorage.setItem(KEY, next ? '1' : '0')
    } catch (e) {
      // private mode: the choice lasts for this visit only
    }
    window.dispatchEvent(new Event(EVENT))
  }, [])
  return [plain, toggle]
}

export const PLAIN_BOOT = `try{if(localStorage.getItem('${KEY}')==='1')document.documentElement.classList.add('plain')}catch(e){}`
