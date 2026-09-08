import { b } from './b.js'

export function init() {}

export async function get() {
  return () => ({ default: 'a' + b(), marker: 'a' + b() })
}
