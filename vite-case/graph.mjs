// Walk the STATIC import graph from remoteEntry.js -- the graph Node's linker must resolve.
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
const dist = resolve(process.argv[2])
const entry = join(dist, 'remoteEntry.js')
const seen = new Map(); const order = []
function statics(code) {
  const out = []
  const re = /(?:^|[;}\s])(?:import|export)\s*(?:[\w*{},$\s]*?\s*from\s*)?["']([^"']+)["']/g
  let m; while ((m = re.exec(code))) if (m[1].startsWith('.')) out.push(m[1])
  return out
}
function walk(file, depth) {
  if (seen.has(file)) return
  if (!existsSync(file)) { seen.set(file, 'MISSING'); return }
  seen.set(file, depth); order.push([file.replace(dist + '/', ''), depth])
  for (const spec of statics(readFileSync(file, 'utf8'))) walk(resolve(dirname(file), spec), depth + 1)
}
walk(entry, 0)
const names = order.map(([f]) => f)
console.log('GRAPH_NODES=' + names.length)
console.log('HAS_PRELOAD_HELPER=' + (names.some(n => n.includes('vite-preload-helper')) ? 'yes' : 'no'))
console.log('HAS_ROLLDOWN_RUNTIME=' + (names.some(n => n.includes('rolldown-runtime')) ? 'yes' : 'no'))
console.log('MAX_DEPTH=' + Math.max(...order.map(([, d]) => d)))
for (const [f, d] of order) console.log('  '.repeat(d) + '- ' + f + ' (d' + d + ')')
