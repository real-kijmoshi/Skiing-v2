import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from './analyze.mjs'
const csv = (...rows) => ['event,elapsed_s,sensor_s,source,'+'x,'.repeat(9)+'x',
  ...rows.map(row=>row+','.repeat(14-row.split(',').length))].join('\n')
test('delayed batch does not count as background delivery',()=>{
  const [,bg,after] = analyze(csv('sample,0,100,Left','background,1','foreground,31',
    'sample,31.01,101,Left','sample,31.02,101.02,Left','stop,32'))
  assert.equal(bg.samples,0)
  assert.equal(bg.deliveryGap,30)
  assert.equal(Math.round(after.sensorHz),50)
})
test('continuous background with a source change',()=>{
  const [,bg] = analyze(csv('out_of_ear,0','background,1','sample,1.1,1,Left',
    'sample,1.2,1.1,Left','sample,1.3,5,Right','foreground,1.4','stop,2'))
  assert.equal(bg.switches,1)
  assert.equal(bg.samples,3)
  assert.ok(bg.deliveryGap<0.11)
  assert.equal(Math.round(bg.sensorHz),10)
})
test('missing stop and malformed timestamps are rejected',()=>{
  assert.throws(()=>analyze(csv('background,1')))
  assert.throws(()=>analyze(csv('sample,0,NaN,Left','stop,2')))
})
