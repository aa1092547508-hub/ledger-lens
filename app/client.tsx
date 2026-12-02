'use client'
import dynamic from 'next/dynamic'

// The app uses window, hash routing and browser storage, so it renders on the client only.
const WebApp = dynamic(() => import('../src/web/WebApp'), { ssr: false, loading: () => null })

export default function Client() {
  return <WebApp />
}
