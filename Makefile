.DEFAULT_GOAL := dmg

MACOS_ARCH := $(shell uname -m | sed 's/x86_64/amd64/')

.PHONY: dmg test
dmg:
	@test "$$(uname -s)" = Darwin || { echo "DMG packaging requires macOS." >&2; exit 1; }
	bun install --frozen-lockfile
	bun run build -- -platform darwin/$(MACOS_ARCH) -sign - -skip-notarize

test:
	bun install --frozen-lockfile
	bun run generate
	IS_UNIT_TEST_ENV=1 go test -gcflags="all=-l -N" ./...
	bun test
	bun run build:web
	bun run test:browser
