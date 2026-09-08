// Stands in for a built remoteEntry.js: a module-type container exposing one
// module. It imports both `b.js` and `c.js`, and `b.js` also imports `c.js`,
// so `c.js` is reached by two sibling paths while the entry graph links.
import { c } from './c.js'
import { b } from './b.js'

export function init() {}

export async function get() {
  return () => ({ default: 'a' + b + c, marker: 'a' + b + c })
}
