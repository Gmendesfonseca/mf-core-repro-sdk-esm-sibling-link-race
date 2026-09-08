// The import below is the whole point: while `c.js` was only ever a leaf, an
// unlinked cache hit for it had no requests left to resolve, so the race was
// invisible.
import { d } from './d.js'

export const c = 'c' + d
