# Runner services

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

## Rule execution order

`runQualityGate` must evaluate rules sequentially in supplied order and preserve the order of each rule's emitted diagnostics that survives filtering. It must skip modes not in `supports` and rules already disabled with no enabling override. A rejected rule invocation must reject the scan rather than return a partial result.

## Runner provider defaults

When no provider is supplied, the runner must use the index filesystem for staged reads or a workspace filesystem otherwise, Git for changes, the host process provider for commands, and a no-op cache. Explicit providers replace their respective defaults independently. The no-op cache must miss every read and retain no writes.

## Rule presence gate

Before invoking a rule with a `when` condition, the runner must evaluate it from the scan filesystem. A marker with a directory type must not satisfy a file condition. Cached directory listings must be scoped to one scan, so a subsequent scan can see additions or removals.

## Worktree file operations

`NodeFileSystemProvider` must read UTF-8 text or raw bytes from the project filesystem and expose directory entries with project-relative slash-delimited paths. File reads and directory listings must propagate filesystem errors. Presence methods must distinguish files from directories and return false if the underlying stat fails.

## Index file operations

`GitIndexFileSystemProvider` must load indexed bytes with a 50 MiB capture limit and decode text as UTF-8. Its directory view must infer directories from indexed descendants and return direct entries deduplicated by child name. Untracked and empty working-tree directories must not contribute entries.

## Host process bounds

The host process provider must use direct executable invocation, not an implicit shell. It must pass the optional timeout in milliseconds and limit captured output to 16 MiB per stream. It must close stdin after forwarding input and tolerate a child closing the input stream early; a buffer overrun must be an execution failure, not a tool exit status.

## Cache write serialization

The JSON cache must serialize operations on the same file path within one process, including across handles. Mutating keys must reload the file under that serialization before updating it and publish a complete JSON object by renaming a unique temporary file. A failed operation must not block later queued operations.

## Cache key digest

`cacheKey` must produce a lowercase SHA-256 hex digest of supplied strings and bytes in argument order. Callers forming composite keys must frame their own fields when different component boundaries need distinct keys.

## Project cache clear

`qg cache clear --rule <rule-id>` must clear only that rule in the selected root's `.local/cache/qg/rules` store. Clearing a missing rule must be harmless. Successful clearance prints `OK`; a store removal failure is a command error, not a successful clear.
