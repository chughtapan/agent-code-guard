# Changelog

## [0.0.27] - 2026-12-25

### Changed

- `max-non-trivial-classes-per-file` exempts a class made with `Base.extend`
  when `Base` is an exempt class declared earlier in the same file. A base
  imported from another file is not followed; name it in `factories`.

## [0.0.26] - 2026-12-25

### Added

- `prefer-values-above-functions`. A constant, schema or enum is reported when
  a function sits above it. A value that needs a function constant or a class
  when the module loads is left where it is.
- `prefer-type-below-first-use`. A type or interface is reported when other
  declarations separate it from its first user. It may sit below that user,
  directly above it, beside the value it shares a name with, or beside the
  value it is derived from with `typeof`.
- Both enforce at `error` wherever the vertical-organization rules are on.
  The plugin's public surface goes from 65 rules to 67.

### Changed

- `prefer-stepdown-function-order` also orders function constants and
  `Effect.fn` constants. A constant that holds an Effect or Layer program is
  ordered as a function; the `programConstructors` option lists what counts.
- `require-stable-file-shell` takes `entryLink`. The `@file` comment's link to
  the entry point is checked only when it is set to `exported`.
- The presets set `no-use-before-define` to check enums and to leave variables
  and classes to the rules above.

## [0.0.25] - 2026-12-24

### Added

- `prefer-yield-over-sequencing-combinators`, enforcing at `error` in `strict`.
  The plugin's public surface goes from 64 rules to 65. It reports
  `Effect.flatMap`, `andThen`, `zipRight`, `zipLeft`, `tap` and `as`, called
  directly or passed to `pipe`, where `yield*` statements in a generator state
  the same steps one per line. `Effect.map`, `Effect.asVoid` and policy
  combinators such as `retry`, `timeout` and `catchTag` are left alone.

### Changed

- `prefer-stepdown-function-order` accepts a helper that two or more functions
  call above, between or below its callers, and an exported function below
  internal ones when an earlier function calls it. A callee above its only
  caller is still reported.
- `no-unsafe-parameter-defaults` allows a plain rename in a destructured object
  parameter, such as `{ message: fields }`. It reported every non-shorthand
  property. An effectful default is now also reported when the destructured
  parameter itself has a default.
- `no-conditional-chaining` accepts an optional or nullable value passed to a
  module-level `const` or function declaration in the same file that resolves
  it. A callee that passes the value on, including from a nested function, is
  still reported.

## [0.0.24] - 2026-11-19

### Added

- `gen-finally`, enforcing at `error` in `recommended` and inherited `strict`.
  The plugin's public surface goes from 63 rules to 64. It reports a `try`
  statement with a `finally` block whose nearest enclosing function is a
  generator passed to `Effect.gen`, `Effect.fn`, `Effect.fn("name")(...)` or
  `Effect.fnUntraced`. Effect abandons the generator when a yielded effect
  fails, so the `finally` block does not run on that path; `Effect.ensuring`
  and `Effect.acquireRelease` do. Plain generators, nested functions and
  `try/catch` without `finally` are left alone.

## [0.0.23] - 2026-11-12

### Fixed

- `require-span-on-exported-effect` no longer reports an export defined as
  `Effect.fn("name")(...)` whose body contains an `Effect.gen`. The function
  already carries the span.
- The `build` and `lint` scripts call `tsc6`, the binary the pinned TypeScript 6
  package installs. They called `tsc`, which that package does not provide.

## [0.0.22] - 2026-11-11

### Removed

- The `agent-code-guard-init` CLI. It printed a config snippet and four setup
  steps that the README's "Hello world" section already carries verbatim, so
  the only thing it added was a second place to keep in sync. Its one unique
  detail, that the project needs a strict `tsconfig.json`, moved into the
  README.

### Changed

- `require-span-on-exported-effect` asks for `Effect.fn("name")` when an
  exported function returns one Effect and sets its span by hand, either a bare
  `Effect.gen` or a pipe with `Effect.withSpan("name")` among its steps.
  `Effect.fn` names the span and records the call site, so the wrapper and the
  trailing span go. The rule fixes the mechanical case itself: a generator with
  nothing piped on but its span and no declared return type. Functions that run
  statements first or pass span options keep their shape and still need a span.
- Rule property tests now live beside the rules they exercise instead of in a
  shared `new-eslint-rules.test.ts`, whose name stopped being true once the
  rules stopped being new. The public rule-surface assertion moved to
  `plugin-configs.test.ts` alongside the other preset checks.

## [0.0.21] - 2026-08-05

### Added

- Three vertical-organization rules, enforcing at `error` in `recommended` and
  inherited `strict`. The plugin's public surface goes from 60 rules to 63.
  - `no-vacuous-jsdoc` rejects a closed grammar of placeholder prose:
    `TODO`, `TBD`, `The <name> result`, `Executes the <name> operation`. Each is
    matched only against the symbol or callable signature the block is
    actually attached to. Short real prose stays valid.
  - `require-stable-file-shell` requires exactly one canonical `@file` overview,
    restricts what may precede it to a hashbang and license comments, and keeps
    the import shell contiguous. Bare side-effect imports must be fenced by
    paired `// agent-code-guard: side-effect-import-begin/end -- evaluation-order:`
    markers, which double as hard Perfectionist partitions.
  - `prefer-stepdown-function-order` keeps exported declarations before internal
    ones and callers before their direct local callees. Cycles are collapsed into
    components, so a mutually recursive pair is ordered as a unit rather than
    reported against itself.
- Executable before/after fixtures that run real ESM module graphs through Node,
  proving the import-sorting phase cannot change evaluation order when the
  stable-shell guard is clean.
- `comment-parser@1.4.1` as a pinned direct runtime dependency, and a bundled
  Perfectionist ordering surface.

### Changed

- The repository now satisfies its own policy. Every file carries a specific
  `@file` overview, imports are sorted, and declarations across 50 files were
  reordered so callers precede their callees. The reorder was verified as pure
  relocation: for every file the multiset of non-blank lines is identical to its
  parent commit.
- `bench/`, `scripts/`, and `tests/` entered lint scope with the policy and were
  brought to the strict bar. Behavior is unchanged: the fixture generator emits
  byte-identical trees and the benchmark round-trips its committed baseline in
  both directions.

### Fixed

- `prefer-stepdown-function-order` no longer reports a constraint that already
  holds. A caller inside a declaration cycle can precede its callee while its
  component does not, so cyclic violations now name the cycle member that
  actually follows the callee.
- Method keys written as string literals are addressable through a dot call, so
  `"read"() {}` is now reachable from `this.read()` in the stepdown graph.
- Rule-correctness property tests lint generated fragments, which carry no file
  overview of their own; the harness supplies one so the shell contract does not
  fire on every fixture.

## [0.0.20] - 2026-07-29

### Fixed

- Extended the Oxfmt compatibility fix for
  `require-assertion-rationale` to grouping parentheses placed on their own
  lines. Blank lines still break the rationale-to-assertion association.

## [0.0.19] - 2026-07-29

### Fixed

- Made `require-assertion-rationale` recognize rationale comments separated
  from an assertion only by the grouping parentheses Oxfmt emits. Comments
  separated by calls or other executable syntax remain invalid.

## [0.0.18] - 2026-07-29

### Fixed

- Corrected the README and init command to match the removal of
  `require-typescript-quality-gate`: consuming repositories remain
  responsible for type checking and lint coverage, but the plugin no longer
  prescribes a particular `tsc` or ESLint command shape.

## [0.0.17] - 2026-07-29

### Breaking

- Removed `require-typescript-quality-gate`. Inferring a repository's
  type-checking contract from package-script text produced false constraints
  around orchestrators, delegated commands, and otherwise valid quality
  pipelines. Consumers that configured the rule explicitly must remove that
  configuration when upgrading.

### Changed

- Type checking remains part of the Google TypeScript Style coverage model,
  but is now an explicit responsibility of each consuming repository. The
  ESLint presets continue to provide type-aware rules without treating one
  package-script shape as the only valid way to run `tsc`.

## [0.0.16] - 2026-07-29

### Breaking

- **Google TypeScript Style is now the blocking minimum.** `recommended` and
  `strict` bundle TypeScript-ESLint, Import-X, directive-comment enforcement,
  JSDoc, SonarJS, and all Agent Code Guard rules. Every enabled diagnostic is
  an error; rules that previously shipped as warnings now block lint.
- **Main presets are type-aware.** They now provide the TypeScript parser with
  `projectService: true`. Linted TypeScript files must belong to a
  `tsconfig.json`, and the default quality script must run `tsc`.
- **The package default export is removed.** Migrate
  `import guard from "eslint-plugin-agent-code-guard"` to
  `import { plugin as guard } from "eslint-plugin-agent-code-guard"`.
- **Export documentation is part of both main presets.** Every top-level
  exported type, interface, enum, class, function, and variable now requires
  substantive JSDoc. The standalone `documentation` preset remains available
  for composition.

### Added

- Maintained Google-style rule mappings across ESLint, TypeScript-ESLint,
  Import-X, and `@eslint-community/eslint-plugin-eslint-comments`.
- Custom semantic rules for nullish aliases, optional syntax, enum boolean
  coercion, TSX component naming, static `this`, private identifiers,
  redundant `public`, parameter defaults/destructuring, numeric coercion, prototype mutation,
  descriptor-defined accessors, and assertion rationales.
- `require-typescript-quality-gate`, which validates that the default quality
  script runs type checking and that `tsconfig.json` explicitly enables the
  required compiler-option floor.
- A clause-by-clause
  [Google TypeScript Style coverage ledger](docs/google-typescript-style-coverage.md)
  that identifies exact rules, compiler enforcement, formatter exclusions,
  and honest review-only boundaries.
- CI now builds first, then runs `pnpm lint` and the full test suite.

### Changed

- The repository migrated to named exports, type-aware self-lint, explicit
  compiler safety options, and Google-style JSDoc on top-level exports.
- Formatter concerns remain deliberately separate: no formatting rule,
  formatter dependency, formatting script, or CI formatting gate was added.

### Fixed

- Quality-gate rules now prove that `tsc`, ESLint, and Knip actually execute:
  delegated scripts are followed safely, command impersonation and shell
  masking and ESLint no-op or non-project targets are rejected, forwarded
  TypeScript project overrides cannot evade the configured compiler floor, and
  package or extended-config changes invalidate cached results.
- Google-style semantic rules now preserve binding and return scope when
  classifying TSX components, resolve aliased React imports and JSX-producing
  mapped returns, respect shadowed globals, and cover aliased, destructured, or
  computed-constant numeric, prototype, and descriptor APIs. Generated setup
  also covers `.ts`, `.tsx`, `.mts`, and `.cts` files.

## [0.0.15] - 2026-07-26

### Fixed

- **`manual-option` and `manual-result` no longer fire on correct use of Effect's `Option` and `Either`.** `addFunctionBody` in `detection/surface.ts` added the property name of every member expression in a function body to the surface's key set, so `Option.some(x)` contributed `some`, `Option.none()` contributed `none`, and `Option.match(...)` contributed `match`. `some` + `none` satisfied `hasOptionBranchPair` and `match` satisfied `hasOptionReusableSignal`, so a function that consumed the algebra reported as one that defined it — the denser and more idiomatic the usage, the likelier the report. Member reads qualified by a namespace-style receiver are now skipped: a qualified read *uses* an algebra, and a hand-rolled *definition* is a separate surface these rules already inspect (object literal, class, type, constructor function), so no true positives are lost. Lower-cased receivers stay harvested, because `option.value` and `result._tag` are evidence of a shape taken apart by hand. The qualifier test is initial-capital rather than the curated `PURE_EFFECT_NAMESPACES` set, so aliased imports (`import * as O from "effect/Option"`) and project-local re-exports are covered. Fixes #82 via #83.

### Changed

- **`docs/rules/manual-algebra/manual-option.md` and `manual-result.md` state the detection boundary.** Both now carry a "Consuming an X is never flagged" section. Worth knowing why: `manual-option.md`'s own **After (preferred)** example calls `Option.some`, `Option.none`, and `Option.match`, and escaped the old detector only because it splits them across two functions — `findSession` carried the `some`/`none` pair without a helper signal, `renderSession` carried `match` with keys normalizing to `onsome`/`onnone`. The same logic written as one function reported. The documentation was safe by accident.

## [0.0.14] - 2026-05-16

### Breaking

- **Architecture rules removed from this package.** The `architecture` preset, all 21 architecture rules (`no-folder-cycle`, `no-cross-domain-sibling-import`, `require-curated-public-facade`, `no-public-vendor-type-leak`, etc.), and the per-rule docs under `docs/rules/architecture/` are gone. Consumers using `extends: ["plugin:agent-code-guard/architecture"]` will now get a clear "preset not found" error from ESLint (regression test covers this). Architecture analysis moved to [safer-by-default](https://github.com/chughtapan/safer-by-default) where it runs as a custom LSP server alongside this floor's syntax rules. Migration: install the safer-by-default Claude plugin (`/plugin install safer@safer-by-default`); its `agent-code-guard-architecture` LSP auto-runs the analyzer in editor + agent context. This narrows the ESLint plugin to per-file syntax checks, which is what `eslint-language-server` and other ESLint hosts run efficiently.
- **`effect` dropped from runtime dependencies.** The two non-architecture files that used `effect` (`tooling/require-knip-in-lint.ts` via `Match`, `utils/ast-refinement/index.ts` via `Brand`) refactored to plain `switch` and a manual `string & { __brand }` smart-constructor pattern respectively. `effect` is no longer a `dependency`; `peerDependencies` still requires `typescript >=5` as before.

### Added

- **Rule metadata carries rationale + doctrine link.** Every rule now sets `meta.docs.description` (a one-line rationale per rule) and `meta.docs.url` (a stable link to the corresponding heading in [`safer-by-default/PRINCIPLES.md`](https://github.com/chughtapan/safer-by-default/blob/main/PRINCIPLES.md)). Any ESLint host that respects `codeDescription.href` (vscode-eslint, eslint-language-server, the editor tooltip) now renders a clickable link from each diagnostic straight to the doctrine that explains why the rule exists. Anchors derive from PRINCIPLES.md heading text at publish time; a CI check (`tests/rule-meta-docs.test.ts`) asserts every rule has both fields and validates anchors against a static fixture of PRINCIPLES.md headings.
- **`src/rules/utils/principles.ts`** — shared `PRINCIPLE_URL` constants so the metadata URLs declare in one place instead of duplicating across 47 rule files.

### Changed

- **README rewritten.** `## Hello world` now leads with a 5-line copy-paste `eslint.config.js` skeleton that produces a working lint run on a TypeScript file (the previous lead opened with ~60 lines of architecture-rule prose). `## Companion` rewritten to point at `safer-by-default` as the ceiling and name the two `lspServers` it declares.
- **Manual brand pattern in `ast-refinement`.** `Brand.nominal` swapped for `string & { __brand: unique symbol }`. Smart constructor stays private to its module; only validated narrower functions construct branded values. Unique-symbol brands mean two brands with the same name string cannot collide at the type level (caught by `/simplify` during the migration).

### For contributors

- `pnpm test:all` now runs 903 tests across 61 files (up from 807); the new `tests/rule-meta-docs.test.ts` adds 94 cases (47 rules × 2 assertions for description + url).
- `bench/` and architecture test exemptions in `eslint.config.js` retained for the perf-phase work that landed earlier; nothing was removed from the bench harness.

## [0.0.13] - 2026-05-11

### Added

- **`agent-code-guard/max-non-trivial-classes-per-file`** — replacement
  for ESLint's built-in `max-classes-per-file`. Exempts classes that
  extend a recognized Effect tag-class factory (`Data.TaggedError`,
  `Data.TaggedClass`, `Data.Class`, `Data.Error`, `Schema.Class`,
  `Schema.TaggedClass`, `Schema.TaggedError`, `Schema.TaggedRequest`,
  `Context.Tag`, `Context.Reference`, `Effect.Service`, `Effect.Tag`).
  The body doesn't change the exemption — a tag class with `override
  toString()` or `static layer = ...` is still a tag class. Co-located
  error groups in `errors.ts` and tag groups in `tags.ts` stop
  fighting the limit. Default `max: 1`. The exemption list is
  configurable via the `factories: string[]` option, so you can
  register custom tag-class factories from other frameworks (e.g.
  `["Data.TaggedError", "MyLib.TaggedThing"]`). Strict preset uses
  the new rule and drops the built-in `max-classes-per-file: 1`.
- **JSDoc lint integration.** Bundles
  [`eslint-plugin-jsdoc`](https://github.com/gajus/eslint-plugin-jsdoc)
  so consumers don't install it separately. `recommended` and `strict`
  pick up the logical and contents rule sets — these validate JSDoc
  content (`valid-types`, `check-types`, `no-types`, `informative-docs`,
  etc.) but never demand JSDoc exists, so they add zero noise on
  undocumented code. `jsdoc/no-undefined-types` is dropped because TS
  resolves type names and pairing it with `no-types: error` would
  produce double diagnostics on `@param {T}` lines. `strict`
  additionally enables the stylistic JSDoc rules.
- **`documentation` preset for barrel exports.** New standalone preset
  (mirrors the `architecture` / `integrationTests` pattern) that turns
  on `jsdoc/require-jsdoc` and the full `require-*` family
  (`require-param`, `require-param-description`, `require-property`,
  `require-property-description`, `require-returns`, etc.) plus
  `require-file-overview`, `require-description-complete-sentence`,
  `match-description`, `check-indentation`, `no-blank-blocks`, and the
  stylistic rules. Configured with `publicOnly: true` and scoped to
  top-level exported declarations. Apply it to your barrel files
  (typically `**/index.ts`) so every exported declaration must carry
  full JSDoc with documented parameters, properties, and return values
  — without forcing internal helpers to also be documented. Param /
  returns *type* tags stay off because TypeScript already provides the
  types.

### Changed

- **`agent-code-guard/prefer-effect-platform` no longer treats every
  `effect` import as evidence of an Effect program.** The "is this an
  Effect file?" heuristic now distinguishes pure utility namespaces
  (`Match`, `Brand`, `Data`, `Option`, `Either`, `Cause`, `Exit`,
  `Chunk`, `HashMap`, `Array`, `Function`, `pipe`, `flow`, …) from
  runtime-bearing namespaces (`Effect`, `Stream`, `Fiber`, `Layer`,
  `Scope`, `Runtime`, `Schedule`, `Cache`, `Pool`, `Queue`, `Hub`,
  `Channel`, `Deferred`, `Ref`, `Metric`, `Tracer`, `Logger`, …).
  `Schema` and `ParseResult` are treated as effectful because
  `Schema.decodeUnknown(s)(input)` returns an Effect. A file that
  only imports pure utilities from `effect` is no longer pushed
  toward `@effect/platform`. Namespace imports (`import * as`) and
  any `@effect/*` import remain conservative triggers.
- **`agent-code-guard/tag-discriminant` is now type-aware and fires on
  every `_tag` comparison whose receiver is an Effect-flavored tagged
  union** (`Effect`, `Either`, `Option`, `Exit`, `Cause`, `Fiber`,
  `Stream`, `ParseResult`, `Data.TaggedError`, `Data.TaggedClass`,
  `Data.TaggedEnum`). Replaces the prior error-name heuristic. Needs
  TypeScript program services (`parserOptions.project`); silently
  skips files without type info. Non-Effect tagged unions (Redux,
  fp-ts, custom user types) are not flagged. Message points users at
  `Effect.catchTag(...)` / `catchTags(...)` for tagged errors and
  `Match.tag(...)` / `Match.discriminator('_tag')` for tagged unions.
- **`agent-code-guard/manual-brand` message now recommends a refined
  brand first** — `Schema.<Primitive>.pipe(Schema.refine(predicate)).pipe(Schema.brand(...))`
  — so the brand witnesses a checked invariant rather than just naming
  the type. `Brand.nominal` stays in the doc as the fallback for opaque
  IDs whose validity is decided elsewhere (e.g., database keys).

### Removed

- **`sonarjs/todo-tag` and `sonarjs/fixme-tag` dropped from `recommended`
  and `strict`.** Inline `TODO:` / `FIXME:` markers are how agents and
  humans flag known-incomplete work next to the code that needs it.
  SonarJS treats every such marker as an error, which is noise for an
  agent-targeted plugin where the markers are the calibration signal we
  want preserved.

## [0.0.11] - 2026-05-08

### Removed

- **`sonarjs/max-lines` no longer in `recommended` or `strict`.** It was
  a near-duplicate of ESLint's built-in `max-lines`, which already runs
  in both presets and supports `skipBlankLines` / `skipComments`.
  Two rules reporting the same finding with slightly different line
  counts is noise. Consumers who want the SonarJS variant can re-enable
  it explicitly. The other SonarJS complexity rules
  (`sonarjs/cognitive-complexity`, `sonarjs/cyclomatic-complexity`,
  `sonarjs/max-lines-per-function`) stay — they each measure something
  the ESLint built-ins don't, or count it differently enough to be
  worth keeping.

## [0.0.10] - 2026-05-08

### Fixed

- **v0.0.9 was unusable for consumers.** The published `dist/` shipped
  `rules/utils/typed-linter/rule-tester.js`, which imports
  `@typescript-eslint/rule-tester` (a devDependency, not a runtime
  dependency). Any consumer that ran ESLint with the plugin loaded
  saw `ERR_MODULE_NOT_FOUND: Cannot find package
  '@typescript-eslint/rule-tester'`.
  Move `rule-tester.ts` into
  `src/rules/utils/typed-linter/test-support/`, which is excluded
  from the build. The barrel `typed-linter/index.ts` now exports
  only `requireServices`. `createTypedRuleTester` stays available to
  this plugin's own tests via the test-support path; consumers never
  see it.
- **Inline rule option types.** Replace the named `Options`
  interfaces in `no-raw-sql` and `prefer-effect-platform` with type
  aliases inlined into the `createRule` generic. tsc still emits a
  clean `.d.ts` (no TS4023) and knip no longer flags an unused
  exported interface.

## [0.0.9] - 2026-05-07

### Added — Effect runtime rules

- **`no-console-in-effect`** (error) — flags `console.log/error/warn/info/debug/trace` calls in files that import from `"effect"` or `"@effect/*"`. Use `Effect.log` / `Effect.logDebug` / `Effect.logError` instead. CLI roots (`cli/`, `bin/`, `cli.ts`) auto-excluded.
- **`no-promise-all-in-effect`** (error) — flags `Promise.all` / `allSettled` / `race` / `any` in files that import Effect. Use `Effect.all` / `Effect.forEach` with explicit concurrency.
- **`prefer-effect-platform`** (error) — single rule with options table. In Effect files, flags raw `fs` / `node:fs` / `http` / `node:http` imports, `process.argv`, bare `fetch()`, raw SQL drivers (`pg`, `mysql2`, `kysely`, `drizzle-orm`, `better-sqlite3`), and CLI libs (`yargs`, `commander`). Per-target opt-out via `{ disable: ["fs", "http", "argv", "fetch", "sql", "cli"] }`.
- **`effect-foreach-requires-concurrency`** (warn) — flags `Effect.forEach` calls without an explicit `concurrency` option. Default sequential is rarely the right answer for I/O work and the silent default obscures the policy.

### Added — Effect logging & observability rules

- **`require-span-on-exported-effect`** (warn) — flags exported `Effect.gen`-bearing values whose subtree never references `withSpan`. Trace boundaries belong on exported Effect surfaces.
- **`handler-requires-span`** (warn) — flags `Effect.gen` bodies in handler/route files (under `handlers/`, `routes/`, or named `*-handler.*` / `*.route.*`) without `withSpan`.
- **`annotate-without-span`** (warn) — flags `Effect.annotateCurrentSpan` calls in files with no `withSpan` reference. Without an enclosing span the annotation silently no-ops.
- **`logger-config-at-boot`** (warn) — flags `Logger.withMinimumLogLevel` / `withConsoleLog` / `withConsoleError` calls outside boot files (entry points, bootstrap, `*.config.*`). Logger config is process-wide.
- **`prefer-annotate-logs`** (warn) — flags `Effect.log*` calls whose second argument is an inline object literal. Use `Effect.annotateLogs({...})` once on the surrounding Effect.

### Added — Effect scope & resource rules

- **`runpromise-requires-scoped`** (error, **typed**) — flags `Effect.runPromise` / `runPromiseExit` / `runSync` / `runSyncExit` whose input Effect's `R` parameter contains `Scope`. Catches "ran but never released." First typed rule in the plugin; gracefully skips files without `parserOptions.project`.
- **`fork-requires-lifecycle`** (warn) — flags `Effect.fork(...)` whose Fiber is structurally discarded (statement context, unassigned `yield*`, unassigned `await`). Suggest capturing the Fiber, or using `Effect.forkScoped` / `Effect.forkDaemon`.
- **`acquire-release-requires-scope`** (warn) — flags `Effect.acquireRelease` / `acquireUseRelease` in files with no `Effect.scoped` / `Layer.scoped` reference. The Scope requirement never gets satisfied.
- **`finalizer-requires-scope`** (warn) — flags `Scope.addFinalizer` calls in files with no scoped frame. Without a Scope, the finalizer never runs.

### Added — Effect schema rules

- **`no-schema-type-cast`** (error) — flags bare casts to `Schema.Schema.Type<typeof S>`, `Schema.Schema.Encoded`, `Schema.Type`, `Schema.Encoded`. Decode through the schema instead of asserting.
- **`prefer-decode-effect-at-boundary`** (warn) — flags `Schema.decodeUnknownSync` / `decodeSync` / `decodeUnknownEither` over `JSON.parse(...)` or `fs.read*` / `fetch` results. Use the Effect-returning decoder so failures stay typed.
- **`parse-into-schema-requires-effect`** (warn) — flags `Schema.decode*(JSON.parse(x))` chains outside an `Effect.try` thunk. `JSON.parse` can throw outside the Effect channel even when the decoder doesn't.

### Added — Effect config rule

- **`prefer-config-redacted`** (warn) — flags `Config.string("name")` calls where `name` matches the secret regex (`api_key`, `secret`, `token`, `password`, `credential`, `private_key`, `bearer`, `access_key`). Use `Config.redacted` so the value renders as `<redacted>` in logs / `JSON.stringify` / stack traces.

### Added — safety rule

- **`no-env-nonnull-assert`** (error) — flags non-null assertions on `process.env.X` reads (`process.env.PORT!`). The bang silences TypeScript without validating the value at runtime; validate or default the read at the boundary instead. Pairs with `no-process-env-at-runtime`.

### Added — architecture rules

- **`no-trivial-sink-file`** (warn) — flags non-test, non-index, non-public files with exactly **one consumer** and a trivial surface (≤2 exports, ≤5 top-level statements) whose sole consumer **uses** the symbols (not just re-exports them). Inline at the call site. Exception: barrel re-export consumers — those count as the public API, not as the sole consumer.
- **`no-fat-orchestrator`** (warn) — flags non-entry-point files with fan-out ≥ 15, fan-in ≤ 1, and ≥ 20 top-level statements. Entry points (index/main/cli, public surface, files under `cli/`/`bin/`, `*.config.*`) are exempt. Calibrated against ESLint's `lib/linter/linter.js` (27 imports, 36 top-level statements).

### Added — typed-linter infrastructure

- **`tsconfig.test.json`** + `src/utils/parser-services.ts` (`requireServices(context)`) + `src/utils/typed-rule-tester.ts` (`createTypedRuleTester()`) + `src/utils/test-support/typed-fixture.ts`. Enables type-aware rules that gracefully skip when `parserOptions.project` is not set, so consumers without typed-linter setup are not broken.
- **`SourceModule.topLevelStatementCount`** field added to the architecture analyzer's project graph (excludes import declarations). Powers `no-trivial-sink-file` and `no-fat-orchestrator`.

### Changed

- **`no-raw-sql`** message is now tool-neutral. Default reads `Raw SQL in .query(); use a typed SQL boundary` (was: "use a query builder (e.g. Kysely)"). New `{ recommend?: string }` option lets consumers name a tool: `["error", { recommend: "@effect/sql" }]` produces `Raw SQL in .query(); use @effect/sql or another typed SQL boundary`. Doc reframed to list Kysely, Drizzle, and `@effect/sql` as examples of typed SQL boundaries, not as "the" recommendation.
- **Architecture rule registry split.** Recommended/preset entries moved from `plugin-rules.ts` to `plugin-presets.ts` to keep both files under the SonarJS max-lines floor.
- **`src/rules/effect/` split into sub-families.** The 17 new Effect rules grouped into `effect/observability/` (6), `effect/scope/` (4), `effect/schema/` (3), `effect/runtime/` (4); the original 5 (effect-error-erasure, effect-promise, either-discriminant, no-effect-error-coalescing, tag-discriminant) stay at the top level. Rule IDs and the public plugin entrypoint are unchanged. Doc layout is unchanged (`docs/rules/effect/` stays flat).

## [0.0.8] - 2026-05-07

### Added — syntax rules

- **`no-conditional-chaining`** (warn) — flags functions that forward an
  optional or nullable parameter to another call without a prior
  early-return guard, default coalesce, or local shadow. Resolve the
  uncertainty at the boundary; let the rest of the call graph receive a
  concrete value. Functions named like parser/normalizer boundaries
  (`parse*`, `decode*`, `normalize*`, `resolve*`, `read*`, `from*`) are
  exempt.
- **`no-effect-error-coalescing`** (warn) — flags `Effect.mapError` /
  `catchAll` / `catchAllCause` callbacks that collapse typed error variants
  into one broad wrapper. Preserve the typed error union or handle each tag
  explicitly.
- **`no-example-only-tests`** (warn) — flags test scopes that accumulate
  example cases without a property/generative invariant. Examples are
  regression anchors; without an invariant they don't state what the suite
  actually proves.
- **`no-exported-brand-constructor`** (warn) — flags exported brand and
  schema constructors (`Brand.nominal`, Effect `Schema.*`, Zod `z.*`,
  TypeBox `Type.*`). Keep constructors local; export derived types and
  boundary functions.
- **`no-manual-brand-constructor`** (warn) — flags reusable cast helpers
  like `asUserId` / `makeUserId` that brand by casting. Brand at a boundary
  (parser, decoder, `Brand.nominal`, `Schema.brand`).
- **`require-knip-in-lint`** (error) — flags `package.json` default lint
  scripts that omit Knip. Dead-code detection only works when it stays in
  the routine path. The plugin re-exposes a bundled
  `agent-code-guard-knip` bin so downstream repos can put Knip in default
  lint scripts without a direct install.

### Added — architecture rules

- **`no-large-folder`** (warn) — flags folders with too many direct
  production children, or too many children once tests are included.
  Defaults: 10 production / 20 including tests / 20 unpaired tests.
- **`folder-readme-required`** (warn) — flags folders with at least N
  semantic children and no README. Default threshold: 4 children.
- **`no-distant-folder-import`** (warn) — flags imports that reach across
  too many folder hops, regardless of layer declarations. Layer rules catch
  direction; this catches reach. Default: 4 hops.
- **`folder-explicit-api-required`** (warn) — flags folders consumed by
  outside code through 2+ concrete files instead of a semantic facade
  (index.ts or declared `facadeFiles`).
- **`file-implicit-boundary-module`** (warn) — flags non-facade files that
  behave like accidental boundaries: 2+ production incoming, 2+ outgoing
  implementation, 2+ exported names.
- **`shared-kernel-cohesion`** (warn) — flags shared helpers whose exports
  serve mostly disjoint consumer communities (median pairwise overlap
  below 0.25). Sample-size guards default to 6+ exports and 4+ consumers.

### Changed

- **The `recommended` preset now folds in the SonarJS recommended
  set.** Every consumer of `recommended` gets the full SonarJS floor
  (bug catches: `no-identical-conditions`, `no-empty-collection`,
  `no-extra-arguments`, `no-useless-catch`; security:
  `no-hardcoded-secrets`, `no-hardcoded-passwords`, `no-hardcoded-ip`,
  `code-eval`, `sql-queries`; regex correctness: `no-invalid-regexp`,
  `slow-regex`, `no-misleading-character-class`, ~50 more) plus the
  agent-code-guard rules. `strict` is now `recommended` plus the strict
  complexity budgets. SonarJS is a runtime dependency.
- **Source layout: rules grouped by family.** `src/rules/<rule>.ts` is now
  `src/rules/<family>/<rule>.ts` under `async-flow/`, `effect/`,
  `manual-algebra/`, `safety/`, `testing/`, and `tooling/`. The architecture
  analyzer continues to live under `src/rules/architecture/`. Each family
  has a README naming what belongs there. The plugin entrypoint and rule
  IDs are unchanged.
- **Doc layout mirrors the source family folders.** Per-rule docs moved
  from `docs/rules/<rule>.md` to `docs/rules/<family>/<rule>.md`.
  Architecture docs already lived under `docs/rules/architecture/` and stay
  there.
- Architecture analyzer fixes: 5s TTL on the report cache so long-lived
  ESLint LSP processes don't show stale warnings until restart;
  per-file memoization for nearest-package-root walks; relaxed the
  100% facade-consumer requirement in `folder-explicit-api-required`
  to 80%.

### Removed

- **`agent-code-guard/no-hardcoded-secrets`** — removed. Replaced by
  `sonarjs/no-hardcoded-secrets` (S6418), which has a larger maintained
  pattern set covering AWS, GCP, Azure, JWT, and generic high-entropy
  strings. The rule is in the `recommended` preset.
- **`docs/architecture-boundary-ledger.md`** — the design doctrine doc was
  retired. The per-rule docs name the design principle each diagnostic
  enforces; the ledger had become redundant narrative.
- The unscoped `knip` bin alias was dropped from `package.json` to
  avoid colliding with downstream Knip direct installs in
  `node_modules/.bin/`. `agent-code-guard-knip` remains.

## [0.0.7] - 2026-05-07

### Added

- **Explicit `layers` option** for `no-upward-layer-import`. Declare your
  architecture as an ordered array of layers (entrypoint → app → domain →
  adapters → kernel, etc.); each layer lists its folder paths and a
  written reason. Layer N may import from any folder in layer N+1, N+2,
  ... (downward, including skipping layers); upward imports flag with
  layer names in the diagnostic message. Folder match uses
  longest-prefix; ties resolve to the lower layer index. Within-layer
  cycles still get caught by `no-folder-cycle`.
- When `layers` are declared and both endpoints of an import land in
  layered folders, `no-cross-domain-sibling-import` defers to the layers
  system entirely. Layers express direction across folders; the sibling
  rule is a fallback for the no-layer case.

### Changed (BREAKING)

- **All architectural list options now default to `[]`.** The plugin no
  longer ships hardcoded opinions. Every architectural policy
  (`forbiddenSubpathSegments`, `implementationPathSegments`,
  `sharedFolderNames`, `infrastructureTypePackages`,
  `allowedPublicSubpaths`, `allowedTestPublicSubpaths`,
  `publicTypePackages`) defaults to an empty array; the user declares
  exactly the values that fit their repo, each with a written reason.
  Each per-rule doc under [`docs/rules/architecture/`](docs/rules/architecture/)
  shows recommended starter values to copy in.
- **Removed the depth-based heuristic in `no-upward-layer-import`.** The
  rule used to use folder-path nesting (child imports parent index) as a
  proxy for layering. It now ONLY fires when `layers` is configured. With
  no layers declared, the rule is dormant. Users who relied on the
  heuristic see fewer diagnostics until they declare their layers.
- **Source layout: the architecture analyzer moved from
  `src/architecture/` to `src/rules/architecture/`.** The analyzer is
  consumed only by the architecture-rule factory; placing it under
  `src/rules/` reflects ownership and removes the cross-domain-sibling
  flag the previous layout produced.

### Fixed

- Architecture test-file classification now treats `test-support/` as
  test-only infrastructure alongside `test-utils/`, fixtures, and
  `__tests__/` folders.

### Testing

- Added property-based coverage for architecture graph behavior:
  source/output specifier resolution, folder SCCs and edge density,
  export declaration classification, public API fallback selection,
  option-schema numeric bounds, and layer-prefix boundary matching.
- Refreshed the checked-in Stryker incremental summary after a
  whole-project run: **85.01%** mutation score, 1,651 killed mutants,
  229 survived mutants, 11 timeouts, and 64 no-coverage mutants.

## [0.0.6] - 2026-05-06

### Added

- Fifteen architecture rules — analyzer reasons about file/folder/package boundaries:
  - **Cycles:** `no-folder-cycle`, `no-root-internal-cycle`
  - **Public package surface:** `no-internal-subpath-export`, `no-public-test-helper-leak`,
    `no-export-star-boundary`, `no-implementation-file-public-entry`,
    `no-large-public-surface`, `require-curated-public-facade`
  - **Type leaks:** `no-public-vendor-type-leak`, `no-public-infra-type-leak`,
    `require-boundary-owned-types`
  - **Layered/domain hygiene:** `no-cross-domain-sibling-import`, `no-upward-layer-import`,
    `no-package-mesh`, `no-inventory-barrel`
- Per-rule docs under [`docs/rules/architecture/`](docs/rules/architecture/).
- Tag-driven npm publish workflow (`.github/workflows/publish.yml`).
- **File-header directive suppression** — `// @agent-code-guard/architecture-exception: <rule-id>`
  followed by a `// reason: <text>` line at the top of a source file suppresses
  that rule for the file. ESLint's per-line `eslint-disable-next-line` does
  not work for architecture rules (their diagnostics report at the Program
  node), so the directive is the right tool. The reason field is required;
  malformed directives surface as `architecture-directive-parse-error`
  diagnostics instead of silently failing to suppress.
- New always-on rule **`architecture-directive-parse-error`** — surfaces
  malformed directive comments. Added to the `recommended` and `architecture`
  presets at error level so directive bugs cannot fail silently.

### Changed

- **BREAKING — option arrays now require structured `{value, reason}` entries.**
  The architecture rule options that used to accept bare-string arrays
  (`publicTypePackages`, `infrastructureTypePackages`, `allowedPublicSubpaths`,
  `allowedTestPublicSubpaths`, `sharedFolderNames`) now require objects with
  a written reason. The schema validates at lint time and rejects bare
  strings; the act of writing the reason IS the architectural
  acknowledgment. Strictness lists (`forbiddenSubpathSegments`,
  `implementationPathSegments`) stay as bare strings because adding entries
  makes the rule stricter, not more permissive.

  Migration:

  ```js
  // Before
  publicTypePackages: ["@typescript-eslint/utils"]
  // After
  publicTypePackages: [
    { package: "@typescript-eslint/utils", reason: "this package is an ESLint plugin" }
  ]

  // Before
  allowedPublicSubpaths: [".", "./cli", "./testing"]
  // After
  allowedPublicSubpaths: [
    { subpath: ".", reason: "primary entrypoint" },
    { subpath: "./cli", reason: "CLI invocation contract" },
    { subpath: "./testing", reason: "consumer test helpers" },
  ]

  // Before
  sharedFolderNames: ["shared", "common"]
  // After
  sharedFolderNames: [
    { folder: "shared", reason: "explicit shared kernel" },
    { folder: "common", reason: "explicit shared kernel" },
  ]
  ```
- **Option validation now uses Effect Schema.** `ArchitectureOptions` is
  defined as an Effect schema in `src/architecture/option-schemas.ts`;
  ESLint receives JSONSchema generated from it via `JSONSchema.make()`,
  and runtime decoding goes through `Schema.decodeUnknownEither`. Schema
  errors come back path-keyed via Effect's `ArrayFormatter` so the user
  sees exactly which option key was wrong.
- **The `recommended` preset now includes the architecture rules at curated severity:**
  7 errors (clear bugs — cycles, exposed internals, uncurated public boundaries,
  vendor-type leaks) and 8 warns (heuristic / layered-architecture / domain-dependent
  rules where the right call needs human judgment). The recommended preset is now
  38 rules total: 27 errors, 11 warns.
- Public-contract declaration is intentionally explicit. When `no-public-vendor-type-leak`
  legitimately fires (ESLint plugins re-exporting `@typescript-eslint/utils`,
  Node-targeted packages using `node:*`), declare the contract via the rule's
  `publicTypePackages` and `packageRuntime` options. No auto-detection, no preset
  shortcuts — typing those packages out *is* the "do I want this in my contract?"
  decision.
- Standalone preset is now `configs.architecture` (was `configs.topology`). All fifteen
  architecture rules at warn-level for incremental adoption.
- Source layout: analyzer subsystem moved from `src/topology/` to `src/architecture/`.
  All identifiers renamed (`TopologyOptions` → `ArchitectureOptions`,
  `cachedProjectTopology` → `cachedProjectArchitecture`, etc.).
- Architecture rule docs moved from `docs/rules/<rule>.md` to
  `docs/rules/architecture/<rule>.md`.

### Removed

- **`agent-code-guard/architecture-boundaries`** (formerly `topology-boundaries`)
  aggregate rule. The standalone `architecture` preset already covers the
  "turn them all on" use case via `...guard.configs.architecture.rules`. Users
  who enabled the aggregate rule directly should switch to the preset spread.

### Fixed

- `src/architecture/check-public-type-leaks.ts` and `src/architecture/source-program.ts`:
  removed mutation-test-confirmed dead code paths (the `@types/node` short-circuit,
  the `property.valueDeclaration` fallback, the `isTypeReference` helper, and the
  `configFile.error` early return) so the analyzer behavior is exactly what the
  tests assert.

### Testing

- New property tests for source-extension detection, sibling-specifier parsing,
  inventory barrel boundary conditions, public-signature depth-limit traversal
  with allowlisted generic containers, and message-content assertions on the
  no-public-vendor-type-leak and no-public-infra-type-leak diagnostics.

## [0.0.5] - 2026-04-24

### Added

- Two new runtime-safety rules:
  - `no-unbounded-concurrency`
  - `no-process-env-at-runtime`
- Per-rule docs and dedicated unit tests for both rules.
- Property coverage for bounded-concurrency false positives and shadowed `process` bindings.

### Testing

- Vitest suite expanded to 566 tests.
- Mutation score verified at 92.33%.

## [0.0.4] - 2026-04-24

### Added

- Three manual-algebra rules:
  - `manual-result`
  - `manual-option`
  - `manual-brand`
- Direct detector coverage in `manual-algebra-detection.test.ts` plus new AST-refinement property tests for unsupported containers and non-return annotations.

### Changed

- `manual-tagged-error` now uses the shared AST refinement helpers more consistently and avoids redundant error-name branches.
- `manual-algebra-detection` was simplified around shared key/literal collection and branch-pair detection, reducing rule-local dead branching.
- Package metadata now points at the `chughtapan/agent-code-guard` repository instead of the old `safer-by-default` repo path.

### Testing

- Vitest suite expanded to 540 tests.
- Mutation score hardened to 94.34%.

## [0.0.3] - 2026-04-22

### Added

- Six new rules focused on Effect/Either/tagged-error discipline:
  - `as-unknown-as`
  - `effect-promise`
  - `effect-error-erasure`
  - `either-discriminant`
  - `manual-tagged-error`
  - `tag-discriminant`

### Changed

- `manual-tagged-error` now catches returned manual tagged values and nested `_tag` payloads passed into error constructors and `Effect.fail(...)`.
- Rule tests were widened to cover private members, computed keys, unsupported AST shapes, and more negative cases around assertions, secrets, and raw throws.

### Testing

- Mutation score hardened to 98.25%.
- Vitest suite expanded to 384 tests.

## [0.0.2] - 2026-04-19

### BREAKING

- **Rule prefix normalized from `safer-by-default/*` to `agent-code-guard/*`.** Consumer configs must update `plugins: { 'safer-by-default': guard }` → `plugins: { 'agent-code-guard': guard }` and all rule IDs from `safer-by-default/<rule>` → `agent-code-guard/<rule>`. The rule namespace now matches the npm package name.
- **Package renamed to `eslint-plugin-agent-code-guard`** (previously `eslint-plugin-safer-by-default`). Rule namespace now matches the package name after the rename above.

### Added

Four new rules:

- **`no-raw-throw-new-error`** — flags `throw new Error(...)` and encourages tagged error types.
- **`no-test-skip-only`** — flags `.skip` and `.only` in test files (ships broken tests silently).
- **`no-coverage-threshold-gate`** — flags coverage-threshold config as a test-quality proxy (Goodhart's law).
- **`no-hardcoded-assertion-literals`** — flags magic-literal values in test assertions (e.g. `expect(x).toBe(42)` where `42` should be a named constant or computed). Includes `isTestFile` utility for test-file detection (supports `/e2e/` patterns).

### Changed

- **`no-hardcoded-secrets` widened to value-shape detection** — now flags long string literals by shape, not just by variable name.
- **Removed `.claude-plugin/` directory.** ACG is ESLint-plugin-only. The safer-by-default Claude Code plugin is distributed from [`chughtapan/safer-by-default`](https://github.com/chughtapan/safer-by-default).
- **`plugin.meta.version` reads from `package.json` at runtime** via `createRequire` (was previously hardcoded and drifted).

### Testing

- **Stryker mutation testing wired as required CI gate** (incremental + ignoreStatic + concurrency 4 + CI cache).
- **fast-check property tests** added for rule correctness.
- `no-raw-sql` mutation score hardened 40.63% → 93.75%.
- `promise-type` mutation score hardened to 100%.

## [0.0.1] - 2026-04-17

Initial release.

### Added

- Nine ESLint rules targeting patterns AI coding agents default to in TypeScript:
  - `async-keyword` — flags the `async` keyword on functions (declarations, expressions, arrows, methods).
  - `promise-type` — flags `Promise<...>` as a function return type annotation.
  - `then-chain` — flags `.then(...)` method calls.
  - `bare-catch` — flags `catch {}` and `catch (_err)` blocks that swallow errors.
  - `record-cast` — flags `as Record<string, unknown>` casts.
  - `no-manual-enum-cast` — flags hand-written `as "a" | "b" | "c"` string-union casts.
  - `no-raw-sql` — flags `.query(...)` calls with SQL string literals and `` sql`...` `` tagged templates.
  - `no-vitest-mocks` — flags `vi.mock`, `vi.hoisted`, `vi.spyOn` in integration tests.
  - `no-hardcoded-secrets` — flags long string literals assigned to secret-like names.
- Two presets: `recommended` (application source) and `integrationTests` (integration-test files).
- Per-rule documentation in `docs/rules/<name>.md` with Before/After examples.
- Companion `SKILL.md` Claude Code skill (`/safer-by-default`) articulating the agent-era code-safety philosophy that underpins the rules.
