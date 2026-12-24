import assert from 'node:assert/strict'
import test from 'node:test'
import { clusterMapPoints } from '../src/utils/mapPointClustering.js'

test('nearby public report points form one tappable group at regional zoom', () => {
  const reports = [
    { id: 'one', latitude: 3.5952, longitude: 98.6722 },
    { id: 'two', latitude: 3.596, longitude: 98.6725 },
    { id: 'three', latitude: 4.5952, longitude: 99.6722 },
  ]

  const groups = clusterMapPoints(reports, 7)

  assert.equal(groups.length, 2)
  assert.deepEqual(groups[0].points.map((point) => point.id), ['one', 'two'])
  assert.equal(groups[0].latitude, (3.5952 + 3.596) / 2)
  assert.equal(groups[0].longitude, (98.6722 + 98.6725) / 2)
  assert.equal(groups.flatMap((group) => group.points).length, reports.length)
})

test('separate points become individually tappable as the user zooms in', () => {
  const reports = [
    { id: 'one', latitude: 3.5952, longitude: 98.6722 },
    { id: 'two', latitude: 3.6052, longitude: 98.6822 },
  ]

  assert.equal(clusterMapPoints(reports, 7).length, 1)
  assert.equal(clusterMapPoints(reports, 13).length, 2)
})

test('invalid map coordinates fail explicitly', () => {
  assert.throws(
    () => clusterMapPoints([{ id: 'bad', latitude: Number.NaN, longitude: 98.6 }], 7),
    { name: 'TypeError', message: 'Koordinat titik peta ke-1 tidak valid.' },
  )
})
