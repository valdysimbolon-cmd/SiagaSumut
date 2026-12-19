export function getRiskMeta(score) {
  if (score >= 76) {
    return {
      level: 'Sangat Tinggi',
      color: '#dc2626',      // Merah
      bgClass: 'bg-red-600',
      badgeClass: 'bg-red-100 text-red-800 border-red-300',
    }
  }
  if (score >= 51) {
    return {
      level: 'Tinggi',
      color: '#f97316',      // Oranye
      bgClass: 'bg-orange-500',
      badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
    }
  }
  if (score >= 26) {
    return {
      level: 'Sedang',
      color: '#eab308',      // Kuning
      bgClass: 'bg-yellow-500',
      badgeClass: 'bg-yellow-100 text-yellow-800 border-yellow-300',
    }
  }
  return {
    level: 'Rendah',
    color: '#22c55e',        // Hijau
    bgClass: 'bg-green-500',
    badgeClass: 'bg-green-100 text-green-800 border-green-300',
  }
}