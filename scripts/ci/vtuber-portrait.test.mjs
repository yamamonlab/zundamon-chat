import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'

test('VTuber manifest matches the retained RGBA sprite sheet', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../src/assets/portrait-manifest.json', import.meta.url), 'utf8'))
  const png = readFileSync(new URL(`../../public${manifest.sheet.src}`, import.meta.url))
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16), manifest.sheet.width)
  assert.equal(png.readUInt32BE(20), manifest.sheet.height)
  assert.equal(png[25], 6, 'source must retain RGBA rather than bake a background')
  assert.equal(createHash('sha256').update(png).digest('hex'), manifest.provenance.sha256)
})
