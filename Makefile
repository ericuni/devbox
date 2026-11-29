.DEFAULT_GOAL := dmg

MACOS_ARCH := $(shell uname -m | sed 's/x86_64/amd64/')

.PHONY: dmg
dmg:
	@test "$$(uname -s)" = Darwin || { echo "DMG packaging requires macOS." >&2; exit 1; }
	bun install --frozen-lockfile
	bun run build -- -platform darwin/$(MACOS_ARCH) -sign - -skip-notarize
