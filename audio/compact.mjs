// Build-only plug-in. The original WAVs, standalone bank.js, tests and
// offline sound comparison tools retain their normal PCM representation.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Predict 16-bit samples with second differences modulo 65536. For each
// block of up to 128 residuals choose the shortest Golomb-Rice code or
// send 16-bit residuals. No resampling, quantization or change in length.
function encode(pcm) {
  const n = pcm.length / 2
  const z = new Uint16Array(n)
  let last = 0,
    older = 0
  for (let i = 0; i < n; i++) {
    const sample = pcm.readInt16LE(2 * i)
    const r = ((sample - 2 * last + older) << 16) >> 16
    z[i] = (r << 1) ^ (r >> 15)
    older = last
    last = sample
  }
  const data = Buffer.alloc(4 + n * 2 + Math.ceil(n / 128))
  data.writeUInt32LE(n, 0)
  let pos = 32
  function write(bits, size) {
    for (let j = 0; j < size; j++, pos++) data[pos >> 3] |= ((bits >> j) & 1) << (pos & 7)
  }
  for (let i = 0; i < n; i += 128) {
    const end = Math.min(i + 128, n)
    let k = 15,
      best = 16 * (end - i)
    for (let a = 0; a < 15; a++) {
      let cost = (1 + a) * (end - i)
      for (let j = i; j < end && cost < best; j++) cost += z[j] >> a
      if (cost < best) {
        best = cost
        k = a
      }
    }
    write(k, 4)
    for (let j = i; j < end; j++) {
      if (k === 15) write(z[j], 16)
      else {
        pos += z[j] >> k
        write(1 | (z[j] << 1), k + 1)
      }
    }
  }
  return data.subarray(0, Math.ceil(pos / 8)).toString('base64')
}

// This is the only function shipped. Each sample is read once when the
// audio graph is initialized. Preserve the existing bank's base64 API.
function unpack(src) {
  const b = atob(src)
  let pos = 0
  function read(n) {
    const j = pos >> 3
    const bits = b.charCodeAt(j) | (b.charCodeAt(j + 1) << 8) | (b.charCodeAt(j + 2) << 16)
    const out = (bits >> (pos & 7)) & ((1 << n) - 1)
    pos += n
    return out
  }
  const count = read(16) + 65536 * read(16)
  let last = 0,
    older = 0,
    k,
    chunk = '',
    bytes = ''
  for (let i = 0; i < count; i++) {
    if ((i & 127) === 0) k = read(4)
    let z = 0
    if (k === 15) z = read(16)
    else {
      while (!read(1)) {
        if (pos > b.length * 8) throw new Error('Truncated audio bank')
        z += 1 << k
      }
      z |= read(k)
    }
    const s = (2 * last - older + ((z >>> 1) ^ -(z & 1))) & 65535
    chunk += String.fromCharCode(s & 255, s >> 8)
    if ((i & 4095) === 4095) {
      bytes += chunk
      chunk = ''
    }
    older = last
    last = s
  }
  return btoa(bytes + chunk)
}

export const compactPcm = {
  name: 'compact-pcm',
  setup(build) {
    build.onLoad({ filter: /[\\/]audio[\\/]bank\.js$/ }, ({ path }) => {
      const source = readFileSync(path, 'utf8')
      const bank = JSON.parse(source.slice(source.indexOf('export default ') + 'export default '.length))
      const getters = Object.keys(bank).map((id) => {
        const packed = encode(Buffer.from(bank[id], 'base64'))
        assert.equal(unpack(packed), bank[id], 'PCM mismatch for ' + id)
        return 'get ' + JSON.stringify(id) + '(){return unpack(' + JSON.stringify(packed) + ')}'
      })
      return { contents: unpack.toString() + '\nexport default {' + getters.join(',') + '}', loader: 'js' }
    })
  },
}
