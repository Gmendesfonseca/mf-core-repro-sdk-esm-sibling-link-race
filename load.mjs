// Loads an ESM ("module"-type) remote entry through @module-federation/runtime's
// public API with no runtime plugins registered, so the SDK's own generic Node
// entry loader (loadScriptNode -> loadModule -> vm.SourceTextModule) is what
// resolves the entry graph. No bundler and no framework are involved: the graph
// under `modules/<case>` is plain hand-written ESM served over http.
//
// Usage: node --experimental-vm-modules ./load.mjs modules/diamond
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { init, loadRemote } from '@module-federation/runtime'

const dir = resolve(process.argv[2] ?? 'modules/diamond')

const server = createServer(async (req, res) => {
  try {
    const body = await readFile(join(dir, req.url.slice(1)))
    res.writeHead(200, { 'content-type': 'text/javascript' }).end(body)
  } catch {
    res.writeHead(404).end('')
  }
})

await new Promise((r) => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`

// A deadlock has to be distinguishable from a result, not just look like a
// hung process.
const timer = setTimeout(() => {
  console.log('TIMEOUT after 12s (the load neither resolved nor rejected)')
  process.exit(2)
}, 12_000)

init({
  name: 'host',
  remotes: [{ name: 'remote', entry: `${origin}/a.js`, type: 'module' }],
  // Deliberately empty: with no loadEntry hook, the SDK's generic Node entry
  // loader is the code path under test.
  plugins: [],
})

try {
  const mod = await loadRemote('remote/thing')
  console.log('OK: marker =', mod?.marker ?? mod?.default)
} catch (error) {
  console.log('FAILED: ' + (error?.message ?? error))
  process.exitCode = 1
} finally {
  clearTimeout(timer)
  server.close()
}
