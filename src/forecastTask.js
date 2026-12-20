import { extend, stepsAhead, spare } from './forecast.js'
import { restore } from './snapshot.js'

// Spare ticks absorb worker latency. The client always uses exactly the
// half second *after* the current physics tick, never an old projection.
export { spare }
export function makeTask() {
  const p = { lookahead: stepsAhead + spare, queue: [], future: null }
  return function solve({state, advance, input}) {
    if (state) {
      p.future = restore(state)
      p.queue = []
    } else {
      if (!p.future || advance > p.queue.length) throw new Error('Forecast window expired')
      p.queue.splice(0, advance)
    }
    const start = p.queue.length
    extend(p, input)
    return p.queue.slice(start)
  }
}
