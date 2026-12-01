# Tingfeng Pure-Geisha Backend Makefile (`server/Makefile`)

GEISHA ?= $(shell command -v geisha 2>/dev/null || command -v geisha3 2>/dev/null || command -v geisha2 2>/dev/null || ls ../geisha.gsa/build/geisha3 ../geisha.gsa/build/geisha2 $(HOME)/code/geisha.gsa/build/geisha3 $(HOME)/code/geisha.gsa/build/geisha2 2>/dev/null | head -n 1)

ROOT_DIR := $(abspath $(dir $(lastword $(MAKEFILE_LIST)))/..)
BUILD_DIR := $(ROOT_DIR)/server/build
BIN := $(BUILD_DIR)/tingfeng-server
SRCS := $(wildcard $(ROOT_DIR)/server/src/*.gsa) $(ROOT_DIR)/server/geisha.toml

.PHONY: all content build test run clean

all: build

content:
	@node "$(ROOT_DIR)/scripts/compile-content.mjs"

build: content $(BIN)

$(BIN): $(SRCS)
	@if [ -z "$(GEISHA)" ] || [ ! -x "$(GEISHA)" ]; then \
		echo "Error: Geisha compiler not found. Set GEISHA=/path/to/geisha" >&2; \
		exit 1; \
	fi
	@mkdir -p "$(BUILD_DIR)"
	cd "$(ROOT_DIR)/server" && MACOSX_DEPLOYMENT_TARGET=14.0 "$(GEISHA)" build -o "$(BIN)"

test: build
	cd "$(ROOT_DIR)" && "$(BIN)" --test

run: build
	cd "$(ROOT_DIR)" && "$(BIN)"

clean:
	rm -rf "$(BUILD_DIR)"
