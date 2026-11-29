#!/usr/bin/env bash
# Run locally on trusted Termux only. No network, no key upload.
set -euo pipefail
umask 077
export GPG_TTY="$(tty)"
src="$HOME/.sona3-signing"
for x in keytool gpg tar sha256sum cmp mktemp; do command -v "$x" >/dev/null || { printf 'Missing tool: %s\n' "$x" >&2; exit 1; }; done
test -s "$src/sona3-release.jks" && test -s "$src/password"
expected=e5a2449657887a0486dda20edad8884cfb3fc85393e22ecd998ef0509e7a1511
actual="$(keytool -exportcert -keystore "$src/sona3-release.jks" -alias sona3 -storepass:file "$src/password" | sha256sum | cut -d ' ' -f1)"
test "$actual" = "$expected" || { echo 'Signer mismatch; stopped.' >&2; exit 1; }
dest="$HOME/storage/downloads"
test -d "$dest" || { echo 'Downloads storage not available.' >&2; exit 1; }
out="$dest/Sona3-signing-backup-$(date +%Y%m%d-%H%M%S).tar.gpg"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
echo 'Choose a NEW strong backup password; keep it separately. Never share it.'
tar -C "$src" -cf - sona3-release.jks password | gpg --symmetric --cipher-algo AES256 --output "$tmp/backup.gpg"
mkdir "$tmp/check"
gpg --decrypt "$tmp/backup.gpg" | tar -xf - -C "$tmp/check"
cmp "$src/sona3-release.jks" "$tmp/check/sona3-release.jks"
cmp "$src/password" "$tmp/check/password"
test ! -e "$out"
cp -- "$tmp/backup.gpg" "$out"
cmp "$tmp/backup.gpg" "$out"
printf 'PASS encrypted backup and byte-for-byte restore: %s\n' "$out"
sha256sum "$out"
