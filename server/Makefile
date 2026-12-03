# Tingfeng Pure-Sidra Backend Makefile (`server/Makefile`)

SIDRA ?= $(shell command -v sidra 2>/dev/null || command -v sidra3 2>/dev/null || command -v sidra2 2>/dev/null || ls ../sidra.sdr/build/sidra3 ../sidra.sdr/build/sidra2 $(HOME)/code/sidra.sdr/build/sidra3 $(HOME)/code/sidra.sdr/build/sidra2 2>/dev/null | head -n 1)

ROOT_DIR := $(abspath $(dir $(lastword $(MAKEFILE_LIST)))/..)
BUILD_DIR := $(ROOT_DIR)/server/build
BIN := $(BUILD_DIR)/tingfeng-server
SRCS := $(wildcard $(ROOT_DIR)/server/src/*.sdr) $(ROOT_DIR)/server/sidra.toml

.PHONY: all build test run clean

all: build

build: $(BIN)

$(BIN): $(SRCS)
	@if [ -z "$(SIDRA)" ] || [ ! -x "$(SIDRA)" ]; then \
		echo "Error: Sidra compiler not found. Set SIDRA=/path/to/sidra" >&2; \
		exit 1; \
	fi
	@mkdir -p "$(BUILD_DIR)"
	cd "$(ROOT_DIR)/server" && MACOSX_DEPLOYMENT_TARGET=14.0 "$(SIDRA)" build -o "$(BIN)"

test: build
	cd "$(ROOT_DIR)" && "$(BIN)" --test

run: build
	cd "$(ROOT_DIR)" && "$(BIN)"

clean:
	rm -rf "$(BUILD_DIR)"
