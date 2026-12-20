const hazardLabels = {
  all: 'Risiko tertinggi',
  flood: 'Banjir',
  landslide: 'Tanah longsor',
}

export function buildRiskShare({
  origin,
  regionCode,
  regionName,
  date,
  hazardType,
  urlHazardType = hazardType,
  level,
  score,
}) {
  const url = new URL('/', origin)
  url.searchParams.set('region', regionCode)
  url.searchParams.set('date', date)
  url.searchParams.set('hazard', urlHazardType)

  const message = [
    `SiagaSumut — ${hazardLabels[hazardType] || hazardLabels.all}`,
    `Wilayah: ${regionName}`,
    `Risiko: ${level} (${score}/100)`,
    `Tanggal prakiraan: ${date}`,
    `Lihat rincian: ${url.toString()}`,
  ].join('\n')

  return {
    url: url.toString(),
    message,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(message)}`,
  }
}
