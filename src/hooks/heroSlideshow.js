import { useEffect, useState } from 'react'

export const HERO_SLIDES = [
  {
    src: '/hero/padangsidimpuan.jpg',
    caption: 'Arsip Sumut: Banjir di Padangsidimpuan — 26 November 2025',
    alt: '',
  },
  {
    src: '/hero/longsor-tapsel.jpg',
    caption: 'Arsip Sumut: Longsor menutup jalan di Tapanuli Selatan — 25 November 2025',
    alt: '',
  },
  {
    src: '/hero/jembatan-taput.jpg',
    caption: 'Arsip Sumut: Jembatan rusak akibat banjir bandang di Tapanuli Utara — 25 November 2025',
    alt: '',
  },
  {
    src: '/hero/rumah-taput.jpg',
    caption: 'Arsip Sumut: Rumah terendam banjir di Tapanuli Utara — 25 November 2025',
    alt: '',
  },
]

export function useHeroSlideshow(paused) {
  const [index, setIndex] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [tabVisible, setTabVisible] = useState(true)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(media.matches)
    update()
    media.addEventListener('change', update)
    const onVisibility = () => setTabVisible(!document.hidden)
    onVisibility()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      media.removeEventListener('change', update)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  useEffect(() => {
    if (paused || reducedMotion || !tabVisible) return undefined
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % HERO_SLIDES.length)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [paused, reducedMotion, tabVisible])

  return { index, setIndex, reducedMotion }
}

