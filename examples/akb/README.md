# AKB specification example

[Command output](spec/output.md) declares a managed assertion. The
[review inventory](spec/review-inventory.md) lists the block, links to
[implementation evidence](output.mjs), and proposes a review batch.
The [configuration](qg.config.yaml) explicitly enables
`@slop-lab/qg-rules-akb` using the built workspace module.

From the repository root after installing dependencies:

```sh
just build
node packages/cli/dist/index.mjs check --root examples/akb --full
```

Change `P1` to `P4` in the inventory to see an importance diagnostic, or remove
`output.mjs` to see a missing evidence diagnostic. Neither the inventory nor
QG records an approval.
