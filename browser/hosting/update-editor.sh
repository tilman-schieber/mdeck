#!/bin/sh
# Puts the newest released browser editor into /srv/mdeck-editor (or the folder
# given), beside the ones before it, and switches to it. To go back:
#   ln -sfn <version> /srv/mdeck-editor/current
# A beta, which is not the newest release, is fetched by its address:
#   MDECK_EDITOR_FROM=https://github.com/tilman-schieber/mdeck/releases/download/v4.0.0-beta.1 update-editor.sh
# Needs curl, tar and sha256sum. Safe to run from a timer: without a new
# release it does nothing.
set -eu
root=${1:-/srv/mdeck-editor}
from=${MDECK_EDITOR_FROM:-https://github.com/tilman-schieber/mdeck/releases/latest/download}
work=$(mktemp -d "$root/.new-XXXXXX")
trap 'rm -rf "$work"' EXIT
curl -fsSL "$from/mdeck-editor.tar.gz.sha256" -o "$work/mdeck-editor.tar.gz.sha256"
name=$(cut -c1-12 "$work/mdeck-editor.tar.gz.sha256")
case $name in *[!0-9a-f]*|'') echo 'The checksum of the release is not one' >&2; exit 1;; esac
# A version that was here before is not taken up again, so going back lasts.
if ls -d "$root"/*-"$name" >/dev/null 2>&1; then exit 0; fi
curl -fsSL "$from/mdeck-editor.tar.gz" -o "$work/mdeck-editor.tar.gz"
(cd "$work" && sha256sum -c --quiet mdeck-editor.tar.gz.sha256)
mkdir "$work/files"
tar -xzf "$work/mdeck-editor.tar.gz" -C "$work/files" --no-same-owner
test -f "$work/files/editor.html" && test -f "$work/files/files-worker.js"
version=$(sed -n "s/.*VERSION = '\([^']*\)-[^-']*'.*/\1/p" "$work/files/files-worker.js" | head -n 1)
chmod -R u=rwX,go=rX "$work/files"
mv "$work/files" "$root/${version:-editor}-$name"
ln -sfn "${version:-editor}-$name" "$root/current"
echo "The editor is now ${version:-editor}-$name"
