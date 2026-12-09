---
'baseline-kit': patch
---

`baseline-kit/remix/server` works with `@remix-run/component` 1.4 and later 1.x, which a fresh install of Remix 3 now gets. Since component 1.2 it had stopped at import with "could not locate the Remix serialization boundary it patches".

- On 1.4 and later 1.x it re-exports Remix's own `renderToStream`, `renderToString` and `ImportMap`, so they are now identical to the `remix/component/server` exports: Remix keeps a nested `Config`'s scope in client-entry props itself. Remix 1.4 also serializes a kit component nested in another client entry as its own entry, carrying its `Config` snapshot, where earlier versions flattened it into host-element props.
- On 1.0–1.1 it keeps its patch, unchanged.
- On 1.2–1.3, which lose that scope and no longer match the patch, it stops at import with a message naming the installed version and asking to update `@remix-run/component` to 1.4 or a later 1.x.
