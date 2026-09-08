> **Correction, after further measurement.** This file originally concluded
> that "the regression is entirely in what the plugin emits". That is wrong.
> The defect is a pre-existing race in `@module-federation/sdk`'s Node entry
> loader, which the plugin's emitted graph merely made observable — see the
> repository root `README.md`, and the plugin-free four-module reproduction
> under `modules/`. The measurements below are accurate as measurements; only
> that attribution was.

# @module-federation/vite 1.21.3 Node-entry-loading regression

## What this demonstrates

Loading a **built** Module Federation remote **in Node** through
`@module-federation/runtime`, with **no runtime plugins registered** (so the
SDK's own generic Node entry loader -- `loadScriptNode` -> `loadModule`,
`vm.SourceTextModule`, in `@module-federation/sdk/dist/node.js` -- is what
resolves the entry) works at `@module-federation/vite@1.21.2` and fails at
`1.21.3` (also reproduced at `1.21.4` and `1.21.5`):

```
[ Federation Runtime ]: Failed to load Node.js entry for remote "remote" from
"http://127.0.0.1:PORT/remoteEntry.js". request for
'./rolldown-runtime-7_rZTKki.js' can not be resolved on module
'http://127.0.0.1:PORT/assets/vite-preload-helper-DxWiKyOd.js' that is not
linked
```

`@module-federation/sdk` is pinned to exactly `2.9.0` by every plugin version
tested here, so the Node loader code is byte-identical across the pass/fail
boundary. The regression is entirely in what the plugin **emits**: starting
at 1.21.3, the emitted `vite-preload-helper-*.js` chunk gains a new *static*
import of a `rolldown-runtime-*.js` chunk. Node's `vm.SourceTextModule`-based
linker (in the SDK, unchanged across versions) cannot resolve that new edge in
the graph, and entry loading fails before `get()`/`loadRemote()` is ever
reached.

The demo remote exposes one trivial React component with `react` and
`react-dom` declared as `singleton: true` shared deps in the default share
scope -- that combination is what changes the code the plugin emits for the
shared-dependency fallback path across this version boundary (see
`vite.config.js` and "Why this shape" below).

## Reproduce

Both halves below run from this directory. Each half is a **full**
`npm install` (never a filtered one) after editing the plugin version in
`package.json`, followed by a version check, a clean build, a static-graph
check, and the actual Node-load attempt, repeated 3x.

### Half A -- 1.21.2 (works)

```sh
# package.json devDependencies already pins @module-federation/vite to 1.21.2
rm -rf node_modules package-lock.json dist
npm install
node -p "require('./node_modules/@module-federation/vite/package.json').version"   # -> 1.21.2
npm run build
node graph.mjs dist
node --experimental-vm-modules ./load-remote-in-node.mjs
```

### Half B -- 1.21.3 (fails)

```sh
sed -i 's/"@module-federation\/vite": "1.21.2"/"@module-federation\/vite": "1.21.3"/' package.json
rm -rf node_modules package-lock.json dist
npm install
node -p "require('./node_modules/@module-federation/vite/package.json').version"   # -> 1.21.3
npm run build
node graph.mjs dist
node --experimental-vm-modules ./load-remote-in-node.mjs
```

To flip back to the working baseline, replace `1.21.3` with `1.21.2` in
`package.json` and repeat the `rm -rf` / `npm install` / build / run steps.
This repository is currently checked in at the **1.21.2 (working)**
baseline.

## Observed output

`@module-federation/sdk` resolved to `2.9.0` and `vite` resolved to `8.2.2` in
every run below (verified after each install).

### 1.21.2 -- static graph (`node graph.mjs dist`)

```
GRAPH_NODES=4
HAS_PRELOAD_HELPER=yes
HAS_ROLLDOWN_RUNTIME=no
MAX_DEPTH=2
- remoteEntry.js (d0)
  - assets/virtual_mf-REMOTE_ENTRY_ID___mfe_internal__remote__remoteEntry_js-BVFmVErO.js (d1)
    - assets/vite-preload-helper-DxWiKyOd.js (d2)
    - assets/dist-BV9lD4fU.js (d2)
```

### 1.21.2 -- Node load, 3x

```
$ node --experimental-vm-modules ./load-remote-in-node.mjs
serving dist at http://127.0.0.1:43131
RESULT: loaded ok, MARKER = remote-owned-marker

$ node --experimental-vm-modules ./load-remote-in-node.mjs
serving dist at http://127.0.0.1:35313
RESULT: loaded ok, MARKER = remote-owned-marker

$ node --experimental-vm-modules ./load-remote-in-node.mjs
serving dist at http://127.0.0.1:33881
RESULT: loaded ok, MARKER = remote-owned-marker
```

3/3 pass, exit code 0 each time.

### 1.21.3 -- static graph (`node graph.mjs dist`)

```
GRAPH_NODES=5
HAS_PRELOAD_HELPER=yes
HAS_ROLLDOWN_RUNTIME=yes
MAX_DEPTH=3
- remoteEntry.js (d0)
  - assets/virtual_mf-REMOTE_ENTRY_ID___mfe_internal__remote__remoteEntry_js-CSF2kvV3.js (d1)
    - assets/vite-preload-helper-1bJTGvTZ.js (d2)
      - assets/rolldown-runtime-7_rZTKki.js (d3)
    - assets/dist-CW13jS7g.js (d2)
```

`vite-preload-helper-*.js` (present at both versions, at the same depth) now
statically imports a new `rolldown-runtime-*.js` chunk that did not exist in
the 1.21.2 build. That is the only structural difference between the two
graphs.

### 1.21.3 -- Node load, 3x

```
$ node --experimental-vm-modules ./load-remote-in-node.mjs
serving dist at http://127.0.0.1:43887
RESULT: FAILED
[ Federation Runtime ]: Failed to load Node.js entry for remote "remote" from
"http://127.0.0.1:43887/remoteEntry.js". request for
'./rolldown-runtime-7_rZTKki.js' can not be resolved on module
'http://127.0.0.1:43887/assets/vite-preload-helper-1bJTGvTZ.js' that is not
linked

$ node --experimental-vm-modules ./load-remote-in-node.mjs
serving dist at http://127.0.0.1:34637
RESULT: FAILED
[ Federation Runtime ]: Failed to load Node.js entry for remote "remote" from
"http://127.0.0.1:34637/remoteEntry.js". request for
'./rolldown-runtime-7_rZTKki.js' can not be resolved on module
'http://127.0.0.1:34637/assets/vite-preload-helper-1bJTGvTZ.js' that is not
linked

$ node --experimental-vm-modules ./load-remote-in-node.mjs
serving dist at http://127.0.0.1:33363
RESULT: FAILED
[ Federation Runtime ]: Failed to load Node.js entry for remote "remote" from
"http://127.0.0.1:33363/remoteEntry.js". request for
'./rolldown-runtime-7_rZTKki.js' can not be resolved on module
'http://127.0.0.1:33363/assets/vite-preload-helper-1bJTGvTZ.js' that is not
linked
```

3/3 fail, exit code 1 each time, identical error text modulo the port number.

## Version table

All rows below share `vite@8.2.2` and `@module-federation/runtime@2.9.0`.

| `@module-federation/vite` | `@module-federation/sdk` (resolved) | `vite build` | Node load (no plugins) | graph nodes | max depth | rolldown-runtime reachable from vite-preload-helper |
|---|---|---|---|---|---|---|
| 1.21.2 | 2.9.0 | pass | **pass** (3/3) | 4 | 2 | no |
| 1.21.3 | 2.9.0 | pass | **fail** (3/3) | 5 | 3 | yes |
| 1.21.4 | 2.9.0 | pass | fail (spot-checked) | 5 | 3 | yes |
| 1.21.5 | 2.9.0 | pass | fail (spot-checked) | 5 | 3 | yes |

1.21.2 and 1.21.3 are each verified 3x deterministically per the method
above. 1.21.4 and 1.21.5 were spot-checked once each (same build, same graph
shape, same failure text) to confirm they sit on the same side of the
regression as reported.

## Why this shape (and what was ruled out)

- A **trivial non-React** remote (`shared: {}`, one plain `.js` expose)
  builds fine but fails **at both versions** with `document is not defined`,
  not the target error. Cause: the plugin's emitted `virtual:mf-exposes`
  chunk always calls Vite's `__vitePreload(loader, deps)` helper with a
  non-empty `deps` array for any real expose (Vite/rolldown associates a
  self+import preload-deps list with every exposed entry chunk), and
  `vite-preload-helper.js` unconditionally touches
  `document.getElementsByTagName(...)` when `deps.length > 0`. That graph
  stayed at depth 2 with no `rolldown-runtime` chunk at either version --
  a real but separate, version-independent Node-compatibility gap in the
  plugin's output. `load-remote-in-node.mjs` stubs a minimal `document`
  (see the comment at its top) purely to route around this *unrelated*
  crash so the actual entry-load path (the thing under test) is what
  determines pass/fail; the stub changes nothing about how the entry
  itself is fetched or linked.
- A **CJS shared dependency without React** (a local `singleton: true`
  `file:` package, `shared: { 'shared-lib': { singleton: true } }`,
  no JSX/no `@vitejs/plugin-react`) was also tried, both as a plain ESM
  package and as a CommonJS one. Both built cleanly at 1.21.3 and both did
  emit *a* `rolldown-runtime-*.js` chunk somewhere in the output -- but in
  neither case was it statically reachable from `vite-preload-helper.js`;
  the graph stayed at 4 nodes / depth 2 / `HAS_ROLLDOWN_RUNTIME=no`, i.e.
  it did not reproduce the specific chunk-linking signature this repro
  targets. React's larger shared-dependency graph (three shared entries:
  `react`, `react/jsx-runtime`, `react-dom` plus its `/client` subpath) is
  what was needed here to get rolldown to actually extract a runtime-helper
  chunk that `vite-preload-helper.js` itself statically imports. This repro
  therefore keeps React rather than reducing further; `react`/`react-dom`
  are pinned to `^19.0.0` and are otherwise unremarkable.

## Files

- `vite.config.js` -- the remote's federation config: one JSX expose, `react`
  and `react-dom` as `singleton: true` shared deps in the default share
  scope. `dts: false` only skips a `tsc` invocation in this tsconfig-less
  repro; unrelated to the bug.
- `src/thing.jsx`, `src/main.jsx` -- the exposed component and a throwaway
  host entry (only exists so `vite build` has an HTML entry point; never
  loaded by the Node repro).
- `index.html` -- HTML entry required by `vite build`; not used by the Node
  repro.
- `load-remote-in-node.mjs` -- serves `./dist` over `node:http`, then calls
  `init({ name, remotes: [{ name, entry, type: 'module' }], plugins: [] })`
  and `loadRemote('remote/thing')`, printing `RESULT: loaded ok` or
  `RESULT: FAILED` plus the error message.
- `graph.mjs` -- walks the static `import`/`export ... from` graph starting
  at `dist/remoteEntry.js` and reports node count, max depth, and whether a
  `vite-preload-helper` / `rolldown-runtime` chunk is present.
