import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL('../' + path, import.meta.url))
const reports = [
  { path: 'traction/', archive: 'verification/traction-3.0.3.html', variable: 'data' },
  { path: 'acceleration/', archive: 'verification/acceleration-3.0.9.html', variable: 'runs' },
]
const paths = ['guides/7500.html', 'guides/4250.html', 'guides/5500.html', ...reports.map(r => r.path)]
const files = path => {
  const report = path.endsWith('/')
  const file = report ? path + 'index.html' : path
  return [report ? 'reports/' + file : file, 'fr/reachlab/' + file]
}

const anchors = html => html.match(/<a\s[^>]*>/gi) ?? []
const attr = (tag, key) => tag.match(new RegExp('\\s' + key + '="([^"]*)"'))?.[1]
const embeds = anchors(read('ReachLab.html').toString()).filter(tag => tag.includes('data-embedded='))

test('Offline help has exactly one bilingual link for each guide and report', () => {
  assert.deepEqual(embeds.map(tag => attr(tag, 'data-path')).sort(), [...paths].sort())
})

for (const path of paths) {
  test(path + ' · English and Canadian French pages link to one another', () => {
    const [en, fr] = files(path)
    for (const [file, lang, target, other] of [
      [en, /^en(?:-CA)?$/, '/fr/reachlab/' + path, /^fr(?:-CA)?$/],
      [fr, /^fr-CA$/, '/reachlab/' + path, /^en(?:-CA)?$/],
    ]) {
      const html = read(file).toString()
      assert.match(attr(html.match(/<html\s[^>]*>/i)?.[0] ?? '', 'lang'), lang, file)
      const switches = anchors(html).filter(tag => /\sdata-lang-switch\b/.test(tag))
      assert.equal(switches.length, 1, file + ' language switch')
      assert.equal(attr(switches[0], 'href'), target, file)
      assert.match(attr(switches[0], 'hreflang'), other, file)
    }
  })

  test(path + ' · both offline copies match the standalone files byte for byte', () => {
    const link = embeds.find(tag => attr(tag, 'data-path') === path)
    assert.ok(link, 'Missing offline help link for ' + path)
    const [en, fr] = files(path)
    for (const [key, file] of [['data-embedded', en], ['data-fr', fr]]) {
      // Compare canonical base64 to catch malformed encodings without dumping a large diff.
      assert.ok(attr(link, key) === read(file).toString('base64'), 'Rebuild the offline copy of ' + file)
    }
  })
}

for (const { path, archive, variable } of reports) {
  test(path + ' · both chart datasets preserve the original measurements', () => {
    const pattern = new RegExp('^const ' + variable + '=(.+)$', 'gm')
    const dataset = file => {
      const records = [...read(file).toString().matchAll(pattern)]
      assert.equal(records.length, 1, file + ' chart dataset')
      return records[0][1]
    }
    const original = dataset(archive)
    for (const file of files(path)) {
      assert.ok(dataset(file) === original, file + ' chart data differs from ' + archive)
    }
  })
}
