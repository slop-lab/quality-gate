# @slop-lab/qg-test-adapter-node-test

Runs Node tests through the current Node executable. Set `files` to test paths or globs.

```sh
npm install --save-dev @slop-lab/qg-test-adapter-node-test
```

```yaml
checks:
  tests:
    type: node-test
    files: ["test/**/*.test.mjs"]
```

Import `createNodeTestCommand(root, check)` and `NodeTestCheckConfig` from this
package. Use the `./node-test-reporter` export directly with Node's CLI.

```sh
node --test --test-reporter=@slop-lab/qg-test-adapter-node-test/node-test-reporter
```
