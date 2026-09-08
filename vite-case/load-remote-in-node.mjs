// Loads the built remote in Node through @module-federation/runtime with NO
// runtime plugins registered, so the SDK's own generic Node entry loader
// (loadScriptNode -> vm.SourceTextModule, in @module-federation/sdk/dist/node.js)
// is what resolves the entry. That loader is identical across the versions
// under test here; only what the plugin emits differs.
//
// Run: node --experimental-vm-modules ./load-remote-in-node.mjs
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { init, loadRemote } from '@module-federation/runtime'

// Minimal `document` stub. This routes around a SEPARATE, version-independent
// issue: the plugin's emitted `virtual:mf-exposes` chunk calls Vite's own
// `__vitePreload(loader, deps)` helper with a non-empty `deps` array, and
// `vite-preload-helper.js` unconditionally does `document.getElementsByTagName`
// etc. when `deps.length > 0` -- so it throws "document is not defined" in
// plain Node at BOTH plugin versions, well after the entry has already
// loaded. Without this stub, that unrelated crash masks the bug this repro
// targets. The stub only no-ops DOM calls; it changes nothing about how the
// entry itself is loaded/linked, which is the code path under test.
globalThis.document ??= {
  defaultView: globalThis,
  head: { appendChild() {} },
  getElementsByTagName: () => [],
  querySelector: () => null,
  createElement: () => ({ setAttribute() {} }),
}

const DIST = new URL('./dist/', import.meta.url).pathname
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html' }

const server = createServer(async (req, res) => {
  const rel = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  try {
    const body = await readFile(join(DIST, rel))
    res.writeHead(200, { 'content-type': TYPES[extname(rel)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end('not found')
  }
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`
console.log('serving dist at', origin)

init({
  name: 'host',
  remotes: [{ name: 'remote', entry: `${origin}/remoteEntry.js`, type: 'module' }],
  // Deliberately empty: no ssrEntryLoaderPlugin, so the SDK's generic Node
  // entry loader is the code path under test.
  plugins: [],
})

try {
  const mod = await loadRemote('remote/thing')
  console.log('RESULT: loaded ok, MARKER =', mod?.MARKER ?? mod?.default?.())
  process.exitCode = 0
} catch (error) {
  console.log('RESULT: FAILED')
  console.log(error?.message ?? error)
  if (process.env.DEBUG_STACK) console.log(error?.stack)
  process.exitCode = 1
} finally {
  server.close()
}
