import '../styles/globals.css'
import { Instrument_Serif, Source_Sans_3, Geist_Mono } from 'next/font/google'
import { SpeedInsights } from '@vercel/speed-insights/next'

const display = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
})
const sans = Source_Sans_3({ subsets: ['latin'], variable: '--font-sans', display: 'swap' })
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' })

export default function App({ Component, pageProps }) {
  return (
    <div id="app-root" className={`${display.variable} ${sans.variable} ${mono.variable} font-sans`}>
      <Component {...pageProps} />
      {process.env.NEXT_PUBLIC_ON_VERCEL && <SpeedInsights />}
    </div>
  )
}
