# effect/control-flow

Effect rules about how a program states the order of its steps. A
generator passed to `Effect.gen` or `Effect.fn` reads top to bottom, one
`yield*` per step; these rules report the forms that hide that order in
nested combinator calls.

| File                                          | Rule                                       | What it flags                                                                                                                          |
| --------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `prefer-yield-over-sequencing-combinators.ts` | `prefer-yield-over-sequencing-combinators` | `Effect.flatMap` / `andThen` / `zipRight` / `zipLeft` / `tap` / `as` / `asVoid`, called directly or passed to `pipe`. `strict` preset. |

The `index.ts` here exports `controlFlowRules`, which the parent `effect/index.ts` spreads into the package's full rule map.
