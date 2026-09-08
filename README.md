# `@module-federation/sdk` Node ESM entry loader: a module reached twice fails to link

`@module-federation/sdk`'s generic Node entry loader publishes a module to its
cache **before** linking it, so a cache hit can hand back a module whose own
imports are not resolved yet. `SourceTextModule.link()` resolves a module's
dependencies concurrently, so a module reachable by two sibling paths gets
handed to the second path mid-link, and Node then reports:

```
[ Federation Runtime ]: Failed to load Node.js entry for remote "remote" from
"http://127.0.0.1:PORT/a.js". request for './d.js' can not be resolved on
module 'http://127.0.0.1:PORT/c.js' that is not linked
```

This is reached whenever a `type: 'module'` remote is loaded in Node with no
`loadEntry` hook registered — i.e. an SSR or Node host that calls `init()`
without a plugin that serves the entry itself.

Affected: `@module-federation/sdk` `2.9.0` (the loader is unchanged across
recent releases; see "How this surfaced" below).

## Reproduce

Requires Node with `--experimental-vm-modules` (the loader uses `vm.SourceTextModule`).

```sh
npm install
npm run diamond   # FAILED: ... './d.js' can not be resolved on module '.../c.js' that is not linked
npm run control   # OK: marker = abcc
npm run cycle     # FAILED (pre-existing; see below)
```

Everything under `modules/` is hand-written ESM served over `node:http`. There
is no bundler, no framework, and no Module Federation build step — only
`@module-federation/runtime`'s public `init()` / `loadRemote()`.

### The three graphs

| case | graph | shared module has imports? | result |
| --- | --- | --- | --- |
| `modules/diamond` | `a -> c`, `a -> b -> c`, `c -> d` | **yes** (`c -> d`) | **FAILED** |
| `modules/control` | `a -> c`, `a -> b -> c` | no | OK: `abcc` |
| `modules/cycle` | `a -> b -> a` | n/a | FAILED |

`diamond` and `control` differ **only** in whether the twice-reached module
`c.js` has an import of its own. That is the trigger: while every
twice-reached module happened to be a leaf, an unlinked cache hit had no
requests left to resolve and the race was invisible.

`cycle` fails both before and after the fix below — this loader does not
support cyclic entry graphs. It is included to pin that they keep failing
*fast* rather than deadlocking, which is what a naive "always wait for the
in-flight link" fix would cause (verified: it turns this case into a hang).

## How this surfaced

Through `@module-federation/vite`. That plugin's `1.21.3` release changed which
branch a default-scope singleton shared dependency takes on a production build
(`fix: defer default-scope singleton fallback imports`, #1173), so the emitted
`vite-preload-helper` chunk went from having no imports of its own to importing
a `rolldown-runtime` chunk. That is precisely the `control` -> `diamond`
transition above, so the same remote that loaded in Node at `1.21.2` stopped
loading at `1.21.3`.

The plugin's output is legitimate; it only changed the graph shape that makes
the loader's pre-existing race observable. `@module-federation/sdk` is pinned
to exactly `2.9.0` by plugin versions `1.21.2` through `1.21.5`, so the loader
code is byte-identical across the boundary where behaviour changes.

`vite-case/` holds that real-world reproduction: a Vite remote with `react` and
`react-dom` as `singleton: true` shared deps, which loads in Node at plugin
`1.21.2` and fails at `1.21.3`/`1.21.4`/`1.21.5`. See `vite-case/NOTES.md`.

## Fix

Track the in-flight link per URL and await it on a cache hit, except when the
cached module is an ancestor of the current request — that case is a cycle,
where waiting would wait on the request it is already serving.

With that change: `diamond` -> `OK: marker = abcdcd`, `control` unchanged,
`cycle` unchanged.
