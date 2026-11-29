.PHONY: build test run clean dev-test dev-keep dev-lan

export TEST_USER ?= tester
export TEST_RESET ?= 1
export OPEN_BROWSER ?= 1
export SKIP_BUILD ?= 0
export SKIP_CLIENT_INSTALL ?= 0
export CLIENT_HOST ?= 127.0.0.1
export CLIENT_PORT ?= 8080

build:
	$(MAKE) -C server build
	npm --prefix client run build

test:
	$(MAKE) -C server test
	npm --prefix client run check
	npm --prefix client run test:portraits
	npm --prefix client run test:battle

run:
	$(MAKE) -C server run

clean:
	$(MAKE) -C server clean
	rm -rf client/dist

dev-test:
	./scripts/dev-test.sh

dev-keep:
	TEST_RESET=0 ./scripts/dev-test.sh

dev-lan:
	./scripts/dev-test.sh --lan
