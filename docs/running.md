# 运行与开发

## 环境

- 服务端与客户端均基于 Geisha 工具链（`geisha` + `sqlite` / `net` / `crema`）及 Node.js（客户端静态与 `/api/bridge` 开发代理）。
- macOS 构建服务端需 `MACOSX_DEPLOYMENT_TARGET=14.0`（`server/Makefile` 已默认设置）。
- Server 默认监听 `127.0.0.1:9160`。

## 常用命令

一条命令编起并启动完整前后端本地测试环境：

```bash
make dev-test
```

默认会按需构建 `server/build/tingfeng-server` 与 `client/dist/wasm/tingfeng.wasm`，随后启动：

- `MUD_DEV_MODE=1 ./server/build/tingfeng-server --host 127.0.0.1 --port 9160`（SQLite WAL 落盘于 `saves/tingfeng.sqlite`）
- 客户端开发服务 `http://127.0.0.1:8080`
- 自动测试入口 `http://127.0.0.1:8080/?test=1&user=tester`（登录/注册 UI 入口为 `http://127.0.0.1:8080/`）

保留存档继续玩或局域网手机直连：

```bash
make dev-keep   # 等价于 TEST_RESET=0 ./scripts/dev-test.sh
make dev-lan    # 绑定 0.0.0.0:8080 并打印本机局域网 IP 链接，方便同 Wi-Fi 手机浏览器打开
```

停止时按 `Ctrl-C`，脚本会同时清理 server 和 client 两个子进程。

可用参数与脚本选项：

```bash
TEST_USER=story1 make dev-test
TEST_RESET=0 make dev-test
OPEN_BROWSER=0 make dev-test
SKIP_BUILD=1 make dev-test
scripts/dev-test.sh --user story1 --no-reset --no-open --lan --client-port 8081 --server-port 9161
```

手动构建与全量测试：

```bash
make build
make test
make -C server run
```

启动 server：

```bash
stack exec tingfeng-exe
```

测试专用 server：

```bash
MUD_DEV_MODE=1 stack exec tingfeng-exe
```

`MUD_DEV_MODE=1` 只用于本地开发。它允许测试入口在登录时重置同名玩家存档，避免每次换新登录名。

打开 client：

```bash
cd client
npm install
npm run dev
```

然后访问 `http://127.0.0.1:8080`。客户端现在是 Vite/Svelte 应用，不能再通过直接打开 `client/index.html` 或普通静态 HTTP server 获得开发体验。

测试专用入口：

```text
http://127.0.0.1:8080/?test=1
```

这个入口会自动用 `tester` 登录，不需要点登录按钮；默认会请求 server 重置 `tester` 的存档并从完整新流程开始。server 必须用 `MUD_DEV_MODE=1` 启动，否则会拒绝重置请求。

可用参数：

- `user=<name>`：指定测试用户名，例如 `?test=1&user=story1`。
- `reset=0`：自动登录但不重置存档，例如 `?test=1&reset=0`。

## 测试

当前测试入口是 [test/Spec.hs](../test/Spec.hs)，覆盖内容包括：

- YAML 世界加载。
- 世界引用校验。
- 移动更新房间内玩家集合。
- 不允许跨房间攻击 NPC。
- 玩家战败不会杀死 NPC。
- 主动招式失败原因、AP/Qi 消耗、战斗快照。
- DoT 效果 tick。
- 威远镖局旧案剧情完整流程：黑衣人显现、玩家独立剧情战斗、回头找老镖师、沿官道护送少年、前厅分离。
- 玩家存档 round trip：剧情状态、位置、房间占位、金钱、背包、已学武功、已准备武功。

本机如果没有 `ghcup`，`stack test` 可能先打印：

```text
ghcup: command not found
Installing 9.10.3 via ghcup failed
Warning: GHC install hook exited with code: 3.
```

只要后续继续用已安装的 GHC 构建并最终显示 `All tests passed` / `Test suite tingfeng-test passed`，测试就是通过的。

## 保存目录

玩家与账号存档写入 [saves/tingfeng.sqlite](../saves/tingfeng.sqlite)（SQLite WAL 模式，首次读取时自动兼容导入旧版 `<player>.json` / `<player>.auth.json`）。测试存档写入 `server/build/test-*`。
