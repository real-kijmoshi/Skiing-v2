// node analyze.mjs Piste-*.csv
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function analyze(csv) {
  const [header, ...rows] = csv.trim().split(/\r?\n/)
  if (!header.startsWith('event,elapsed_s,sensor_s,source,')) throw Error('Expected PisteMotion CSV')
  let phase = 'baseline', start = 0, deliveries = [], previous = -1
  const result = []
  function close(end) {
    let last = start, gap = 0, switches = 0, intervals = 0, period = 0, sensorGap = 0
    for (const [index, sample] of deliveries.entries()) {
      gap = Math.max(gap, sample.time - last)
      last = sample.time
      const prev = deliveries[index-1]
      if (!prev) continue
      if (prev.side !== sample.side) { switches++; continue }
      const dt = sample.sensor - prev.sensor
      if (dt > 0) { intervals++; period += dt; sensorGap = Math.max(sensorGap, dt) }
    }
    if (end > start) result.push({
      phase, seconds: end-start, samples: deliveries.length, switches,
      sources: [...new Set(deliveries.map(s=>s.side))].join('/'),
      sensorHz: period ? intervals/period : null, sensorGap: period ? sensorGap : null,
      deliveryGap: Math.max(gap,end-last)
    })
    start = end
    deliveries = []
  }
  for (const row of rows) {
    const fields = row.split(',')
    const [event,elapsed,sensor,side] = fields
    const time = Number(elapsed)
    if (fields.length !== 14 || !elapsed || !Number.isFinite(time) || time < previous) throw Error('Invalid CSV row')
    previous = time
    if (event === 'sample') {
      if (!sensor || !Number.isFinite(+sensor)) throw Error('Invalid sensor timestamp')
      deliveries.push({time,sensor:+sensor,side})
    } else if (event !== 'zero') {
      close(time)
      phase = event
    }
  }
  if (phase !== 'stop') throw Error('Incomplete test')
  return result
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const path of process.argv.slice(2)) {
    console.log(path)
    console.table(analyze(readFileSync(path,'utf8')))
  }
}
