import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '我的财务',
    short_name: '我的财务',
    description: '拍张小票就能记账：净资产、预算、储蓄目标、投资。',
    start_url: '/',
    display: 'standalone',
    background_color: '#0b0c0d',
    theme_color: '#0b0c0d',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
