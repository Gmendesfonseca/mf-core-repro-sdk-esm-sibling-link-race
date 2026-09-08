import { get } from './a.js'

export function b() {
  return typeof get === 'function' ? 'b' : 'b'
}
