import { useEffect, useState } from 'react'

export const HERO_SLIDES = [
  {
    src: '/hero/padangsidimpuan.jpg',
    caption: 'Arsip Sumut: Banjir di Padangsidimpuan — 26 November 2025',
    titleBefore: 'Saat ',
    titleHighlight: 'air naik',
    titleAfter: ', waktu bersiap sangat berharga',
    description:
      'Foto arsip banjir di Padangsidimpuan ini mengingatkan pentingnya memantau prakiraan hujan dan indeks kewaspadaan sejak dini. Indeks bukan prediksi pasti maupun peringatan resmi.',
    alt: '',
  },
  {
    src: '/hero/longsor-tapsel.jpg',
    caption: 'Arsip Sumut: Longsor menutup jalan di Tapanuli Selatan — 25 November 2025',
    titleBefore: '',
    titleHighlight: 'Longsor',
    titleAfter: ' dapat menutup jalan dalam sekejap',
    description:
      'Foto arsip longsor di Tapanuli Selatan menunjukkan akses warga bisa terputus tiba-tiba. Pantau indeks kewaspadaan dan informasi resmi sebelum bepergian di kawasan rawan.',
    alt: '',
  },
  {
    src: '/hero/jembatan-taput.jpg',
    caption: 'Arsip Sumut: Jembatan rusak akibat banjir bandang di Tapanuli Utara — 25 November 2025',
    titleBefore: '',
    titleHighlight: 'Banjir bandang',
    titleAfter: ' dapat memutus akses warga',
    description:
      'Foto arsip jembatan rusak di Tapanuli Utara menjadi pengingat bahwa arus deras dapat merusak penghubung antarwilayah. Siapkan jalur alternatif dan ikuti arahan petugas.',
    alt: '',
  },
  {
    src: '/hero/rumah-taput.jpg',
    caption: 'Arsip Sumut: Rumah terendam banjir di Tapanuli Utara — 25 November 2025',
    titleBefore: '',
    titleHighlight: 'Rumah terendam',
    titleAfter: ', keluarga harus siap mengungsi',
    description:
      'Foto arsip rumah terendam di Tapanuli Utara mengingatkan pentingnya menyiapkan dokumen, obat, dan kebutuhan darurat sebelum air memasuki permukiman.',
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

