// TEMPORARY: renders the hero scene alone so the poster frames can be captured. Delete before merge.
import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
const HeroScene = dynamic(() => import('../components/hero/HeroScene'), { ssr: false })
export default function SceneLab() {
  const [view, setView] = useState(null)
  const label = useRef(null)
  useEffect(() => setView(new URLSearchParams(location.search).get('view') || 'wide'), [])
  if (!view) return null
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0B1026' }}>
      <HeroScene view={view} still dprMax={2} labelRef={label} onReady={() => setTimeout(() => (window.__ready = true), 400)} />
      <span ref={label} id="anchor" style={{ position: 'absolute', width: 6, height: 6, marginLeft: -3, marginTop: -3, background: 'transparent' }} />
    </div>
  )
}
