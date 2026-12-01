#!/usr/bin/env bash
set -euo pipefail

# The runner starts a verified script copy with the checkout as its cwd.
repository_root=$(pwd -P)

if [[ -e .git || -L .git ]]; then
  printf '%s\n' 'Native source CI expects a snapshot without .git' >&2
  exit 1
fi
apt=()
if (( EUID != 0 )); then
  apt=(sudo -n)
fi
"${apt[@]}" apt-get update
"${apt[@]}" apt-get install -y --no-install-recommends \
  ca-certificates curl gcc git libc6-dev xz-utils

# The runner supplies only tracked source, even for paths that match ignores.
# The bind-mounted checkout may be owned by a different UID than the job.
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=safe.directory
export GIT_CONFIG_VALUE_0="$repository_root"
git init --quiet
git add --all --force -- .

work=$(mktemp -d /tmp/qg-source.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/bin" "$work/pnpm" "$work/python"
export PATH="$work/bin:$work/python/bin:$PATH"
export PNPM_CONFIG_STORE_DIR="$work/pnpm-store"

fetch() {
  local url=$1 sha=$2
  archive="$work/${url##*/}"
  curl --fail --silent --show-error --location "$url" --output "$archive"
  printf '%s  %s\n' "$sha" "$archive" | sha256sum --check
}

# Keep tool versions in sync with mise.toml. Digests are for Linux x86-64.
fetch https://nodejs.org/dist/v24.21.0/node-v24.21.0-linux-x64.tar.xz \
  fd8e59d5a511510f6a298afb548f18c7d2b1be404d8b4a27d94fbe49f56cb2d6
tar -xJf "$archive" -C "$work" --strip-components=1

pnpm_version=$(node -p 'require("./.dim/pnpm-toolchain.json").version')
pnpm_sha256=$(node -p 'require("./.dim/pnpm-toolchain.json").sha256')
fetch "https://registry.npmjs.org/pnpm/-/pnpm-$pnpm_version.tgz" "$pnpm_sha256"
tar -xzf "$archive" -C "$work/pnpm" --strip-components=1
chmod +x "$work/pnpm/bin/pnpm.cjs"
ln -s ../pnpm/bin/pnpm.cjs "$work/bin/pnpm"

just_url=https://github.com/casey/just/releases/download/1.47.0
fetch "$just_url/just-1.47.0-x86_64-unknown-linux-musl.tar.gz" \
  8fade096b572733d978eaf9bd2178c9a6e706858efce19f8771a4108784eeea6
tar -xzf "$archive" -C "$work/bin" just

python_url=https://github.com/astral-sh/python-build-standalone/releases/download/20260414
fetch "$python_url/cpython-3.14.4%2B20260414-x86_64-unknown-linux-gnu-install_only_stripped.tar.gz" \
  fe9a9c32d13870af632cbac3dfc7528ae53597e94472aa4c7d6a42e8166136cd
tar -xzf "$archive" -C "$work/python" --strip-components=1

install_rust_component() {
  local component=$1 sha=$2 name
  name="$component-1.97.1-x86_64-unknown-linux-gnu"
  fetch "https://static.rust-lang.org/dist/2026-07-16/$name.tar.xz" "$sha"
  tar -xJf "$archive" -C "$work"
  "$work/$name/install.sh" --prefix="$work" --disable-ldconfig
}
install_rust_component rustc 9819d0a32d56bd339585319c80260e332779f5541fd66838ab7e016d6c814819
install_rust_component rust-std 1c1e704ae80126b7de34f72ea2825f7fd01736dec20732faed47374b95282fba
install_rust_component cargo e1be5f5ff7f7f80ca506fb65770b759edbdc6d303781ed71c5de8ec8a8394779

node --version
pnpm --version
just --version
python --version
rustc --version
cargo --version
# Keep file-level Biome invocations from oversubscribing the runner.
BIOME_THREADS=$(node -p 'Math.min(4, require("node:os").availableParallelism())')
export BIOME_THREADS
time pnpm install --frozen-lockfile
node node_modules/@biomejs/biome/bin/biome --version
time just ci
