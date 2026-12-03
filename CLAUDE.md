# CLAUDE.md

This file provides guidance when working with code in this repository.

## Project Overview

**听风录（Tingfeng）** is a full-stack pure-Sidra Wuxia MUD with a **pure-Sidra WebSocket backend** (`server/src/`) and a **pure-Sidra Wasm Canvas2D web client** (`client/sdr/`).

**Tech Stack:**
- **Backend (`server/src/*.sdr`)**: Self-hosted Sidra (LLVM 20 native compilation), built on `std.control` HKT hierarchy (`Functor -> Applicative -> Monad`), multi-parameter `Concept`s with functional dependencies (`MonadState`, `MonadReader`, `MonadError`, `MonadWriter`, `MonadRng`), symmetric combat `Lens`, persistent AVL `OrdMap`/`OrdSet`, native indentation-aware YAML -> `std.codec.Value` parser + combinator `Decoder`/`Encode` pipelines, and sequential `std.actor.Actor` session/outbox concurrency.
- **Client (`client/sdr/src/*.sdr`)**: Self-hosted Sidra `--target wasm32` (`tingfeng.wasm` + freestanding segmented Mark-Sweep `wasm_rt.o`), streaming Canvas2D command tape UI & ink-wash silhouette combat choreographer (`2-Bone IK`, hit-stop, delayed presentation HP commit, and `/battle-lab.html` stage).
- **Content (`resources/scripts/`)**: Data-driven YAML/JSON maps, NPCs, martial arts, items, effects, combat action timings, and quests.
- **Persistence (`saves/`)**: PlayerSave v6 JSON files.

## Build & Verification Commands

```bash
# Compile server/build/tingfeng-server
make build

# Run the full 9-suite backend & live WebSocket loopback tests
make test

# Run the WebSocket server (listens on 127.0.0.1:9160 by default)
make run

# One-command local dev mode (MUD_DEV_MODE=1 server + client dev server)
make dev-test

# Client checks, Wasm bundle & tests
npm --prefix client run check
npm --prefix client run build
npm --prefix client run test:portraits
npm --prefix client run test:battle
npm --prefix client run test:battle:browser
```

## Backend Module Layout (`server/src/`)

- `mod.sdr` — CLI entry point (`--test`, `--host`, `--port`, `--scripts`, `--saves`)
- `fp.sdr` — Higher-kinded & multi-param effect prelude (`Ord`, `Semigroup`, `Monoid`, `MonadWriter`, `MonadRng`, `Lens`, rounding/UTF-8 helpers)
- `ordmap.sdr` — Persistent `Send`-safe AVL `OrdMap k v` & `OrdSet k`
- `yaml.sdr` — Native pure-Sidra YAML 1.2 subset parser -> `std.codec.Value` + `Configurable` Concept
- `entity.sdr` — Domain models, `Decoder`/`Encode` pipelines, and derived stat formulas
- `creation.sdr` — Character creation `Monoid` bonus algebra & initial player setup
- `progression.sdr` — Pure martial art leveling, foundation sharing, and reward curves
- `quest.sdr` — Quest models and `tagged` story trigger/condition/action decoders
- `world.sdr` — Asset directory loading and referential/tier integrity validation
- `message.sdr` — 100% Aeson-compatible `NetEvent` / `PlayerAction` / `ActionResp` wire codecs
- `combat.sdr` — Pure deterministic `Combat a` monad with symmetric `Lens Battle BattleState` (`playerSideL` / `enemySideL`)
- `state.sdr` — Transactional `Game a` monad over persistent `GameState` (free rollback on `GameException`)
- `gameplay.sdr` — Story machine, training queue, shop/equipment/medicine, recovery, and battle orchestration
- `database.sdr` — `PlayerSave` v6 JSON persistence & legacy migration/prepared-slot folding
- `logging.sdr` — Structured `$MUD_LOG_LEVEL` logger
- `hub.sdr` — `Actor HubState` coordinator, per-client `Actor WsConn` FIFO outbox, and `1000ms` / `50ms` monotonic tickers
- `spec.sdr` — Full gameplay, combat, progression, story, persistence & WebSocket loopback test suite

## Frontend Module Layout (`client/sdr/src/`)

- `mod.sdr` — 18 `tf_*` WebAssembly exports, browser host `extern`s, global `Cell` GC roots, and native CLI spec entry
- `prelude.sdr` — `std.control` HKT re-exports, `Ord`/`Semigroup`/`Monoid`/`MonadWriter`, IEEE-754 math, UTF-8/CJK width & `StringBuf` tape formatters
- `ordmap.sdr` — Persistent AVL `OrdMap k v` & `OrdSet k`
- `i18n.sdr` — Bilingual (`Zh`/`En`) UI dictionary, martial art rank titles, and system/error message formatting
- `protocol.sdr` — Wire codecs (`std.json` + `std.codec`) 100% compatible with `server/src/message.sdr`
- `pose.sdr` — 41 SVG silhouette poses, rig inheritance/blending, 2-Bone analytic IK, and organic Catmull-Rom/Bezier rib/limb geometry
- `catalog.sdr` — `combat_actions/*.json` & `staging.json` preset inheritance and choreography loading
- `battle.sdr` — Deterministic combat timeline resolver, IK contact pinning (`PinHand`/`PinFoot`/`PinBlade`), hit-stop clock, and ink particle bursts
- `state.sdr` — Pure `ClientM` (`MonadState ClientModel` + `MonadWriter (List ClientCmd)`) state machine across 12 cohesive domain sub-records
- `uicanvas.sdr` — Streaming O(1) `StringBuf` full-canvas Song-dynasty Xuan-paper UI layout & hitbox collector
- `render.sdr` — Single-pass backdrop, cartographic map stage, ink-wash combat stage, and `/pose-sheet.html` assembler
- `spec.sdr` — Native portrait & combat IK/timeline/share-split verification suites
