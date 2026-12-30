# @systemfsoftware/omp-claude-compat

## 6.0.0

### Major Changes

- Require `effect` and `@effect/platform-node` 4.2.1 or newer.

  Parsed hook output fields are now absent rather than `undefined` when a hook omits them, and `updatedInput` values are typed as JSON.

- Require Node.js 26 or later. The package now declares `engines.node` as `>=26.0.0`, the line the workspace tests on.

## 5.0.5

### Patch Changes

- Releases are versioned by pnpm from this version on. The code is unchanged.

## 5.0.4

### Patch Changes

- Remove the unresolvable `@std/toml` runtime dependency. It was declared as `jsr:^1.0.11`
  (rewritten to `npm:@jsr/std__toml` on publish) but the build already inlines it via
  `deps.alwaysBundle`, so no consumer could install the package without manually mapping the
  `@jsr` scope to `https://npm.jsr.io/`. `@std/toml` and `@systemfsoftware/effect-cell-types`
  are bundled at build time, so both now live in `devDependencies` only, and the empty
  `dependencies` and `optionalDependencies` entries are gone.

  The plugin still handles the same host events with the same results. No release is warranted.

## 5.0.3

### Patch Changes

- Remove the unresolvable `@std/toml` runtime dependency. It was declared as `jsr:^1.0.11`
  (rewritten to `npm:@jsr/std__toml` on publish) but the build already inlines it via
  `deps.alwaysBundle`, so no consumer could install the package without manually mapping the
  `@jsr` scope to `https://npm.jsr.io/`. `@std/toml` and `@systemfsoftware/effect-cell-types`
  are bundled at build time, so both now live in `devDependencies` only, and the empty
  `dependencies` and `optionalDependencies` entries are gone.
