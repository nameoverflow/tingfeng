# 协议与存档

## WebSocket 连接

server 监听：

```text
127.0.0.1:9160
```

连接后第一条消息必须是 `Login`：

```json
{
  "tag": "Login",
  "username": "tester",
  "password": ""
}
```

登录成功后，server 会创建或加载玩家，并发送当前 `playerView`。

本地测试入口使用同一个 `Login` 消息，但把 `password` 设为特殊值：

```json
{
  "tag": "Login",
  "username": "tester",
  "password": "__dev_reset"
}
```

只有 server 以 `MUD_DEV_MODE=1` / `true` / `TRUE` 启动时，才接受这个重置请求。重置会删除 SQLite（及遗留 JSON）中该玩家的存档与账号记录，清理内存里的玩家、战斗、剧情状态和房间占位，然后按 `default_player.yaml` 创建同名新角色。正常模式下会返回：

```json
{"tag":"ErrorMsg","contents":{"errorSummaryCode":"dev_mode_required","errorSummaryParams":{}}}
```

## 客户端动作

动作统一包在：

```json
{
  "tag": "NetPlayerAction",
  "contents": { "...": "..." }
}
```

当前支持的 `contents`：

```json
{"go":"North"}
{"talk":"wounded_escort"}
{"talk":"temple_black_clad"}
{"perform":"steady_cut"}
{"train":"weiyuan_sword"}
{"practice":"weiyuan_sword"}
{"practice":{"art":"weiyuan_sword","times":10}}
{"learn":{"teacher":"wounded_escort","art":"weiyuan_sword","times":1}}
{"study":"weiyuan_sword_manual"}
{"study":{"item":"weiyuan_sword_manual","times":10}}
{"research":"weiyuan_sword"}
{"meditate":40}
{"meditate":{"amount":20,"times":10}}
{"enable":{"type":"sword","art":"weiyuan_sword"}}
{"prepare":{"type":"sword","art":"weiyuan_sword"}}
{"use":"weiyuan_sword_manual"}
{"say":"..."}
{"other":"view"}
{"other":"quests"}
{"other":"inventory"}
{"other":"arts"}
{"other":"halt"}
```

`train` 是旧客户端兼容入口，等价于练一次。养成动作可带 `times`（上限 100），进入 busy 队列，`{"other":"halt"}` 停下；规则见 [角色养成系统设计](./character-progression.md)。`prepare` 是 `enable` 的别名。

`PlayerStatsMsg` 额外带 `playerStatsSummaryPotential`、`playerStatsSummaryCombatExp`、`playerStatsSummaryInjuredSeconds` 和 `playerStatsSummaryBusy`（当前 busy 队列：动作、目标、已完成、剩余、本步剩余秒数）。`ViewMsg` 的人物带 `teaches`（可教武功和上限）。`ArtsMsg` 每项带熟练度、阶、是否启用、`research_from` 和下一级的阻碍。队列结束发 `SystemMsg training_finished`，参数为 `action`、`target`、`completed` 和可选的 `reason`。

`other: "arts"` 用于查询已学武功、等级、学习门槛和已解锁招式。

## Server 响应

响应是 `ActionResp` 的 Aeson generic JSON。主要消息：

- `MoveMsg`
- `ViewMsg`
- `AttackMsg`
- `CombatEventMsg`
- `CombatSettlementMsg`
- `ActiveSkillFailureMsg`
- `BattleStateMsg`
- `StoryMsg`
- `QuestLogMsg`
- `InventoryMsg`
- `ArtsMsg`
- `RewardMsg`
- `UseItemMsg`
- `DialogueMsg`
- `SayMsg`
- `PlayerStatsMsg`
- `SystemMsg`
- `ErrorMsg`

`PlayerResp` 是 `(PlayerId, ActionResp)`，server 只把响应发给对应玩家。

server 不直接返回英文 UI 句子。固定系统文案使用结构化消息：

```json
{"tag":"SystemMsg","contents":{"systemMessageKey":"welcome","systemMessageParams":{"users":"tester"}}}
{"tag":"ErrorMsg","contents":{"errorSummaryCode":"unable_to_move","errorSummaryParams":{"direction":"North","room":"开封城外破庙口"}}}
```

client 根据 `systemMessageKey` / `errorSummaryCode` 和参数做本地化。剧情文本、NPC 名字、房间描述、武功招式文案仍由脚本内容决定，不放进 UI i18n 表。

战斗事件使用统一的 `CombatEventMsg`。普通攻击、主动招式、DoT/HoT tick 都走这条消息。

典型普通攻击事件：

```json
{
  "tag": "CombatEventMsg",
  "contents": {
    "kind": "normal",
    "actorName": "无名客",
    "targetName": "沉默木人",
    "message": { "kind": "script", "text": "以拳试人" },
    "damage": 16,
    "heal": null,
    "result": "hit",
    "hits": [{ "result": "hit", "damage": 16, "heal": null }],
    "visual": {
      "actionId": "rig.fist.punch_a",
      "tags": ["fist", "strike"],
      "durationMs": 450,
      "params": null
    }
  }
}
```

- `hits`：逐段结果，段数等于该动作 manifest 的 `hits` 数（未声明时为 1）。多段招式每段各自判定闪避/招架，`damage` 是命中段之和；顶层 `result` 只要有一段命中就是 `hit`，否则取第一段的结果。
- `visual.durationMs`：动作剪辑时长（不含接近步法），客户端按它缩放整段表现。服务端的行动锁 = 这个时长 + manifest 里 `approach.durationMs`。
- `visual.params`：武学 YAML 里 `animation.params` 原样透传，见 [battle-animation.md](./battle-animation.md)。

`contents.kind` 当前取值：

- `normal`
- `active_skill`
- `effect_tick`

`contents.result` 当前取值：

- `hit`
- `dodge`
- `parry`
- `effect`

`message` 是战斗文本或效果 tick 描述：

```json
{"kind":"script","text":"一剑刺出。"}
{"kind":"effect_tick","effectId":"bleeding","effectName":"血痕","effectKind":"dot","amount":8}
```

`visual` 是表现提示，不是浏览器实现细节。server 只发送动作池、指定动作和语义 tag；图片路径、CSS class、VFX DOM 和具体时长由 client catalog/resolver 决定。

`CombatSettlementMsg` 仍是独立消息。client 会把结算排在战斗动画队列末尾，最后一个 half-turn 播完后再显示胜负并关闭战斗面板。

`ActiveSkillFailureMsg` 不再是文本，而是原因对象：

```json
{"reason":"need_ap","required":60,"current":0}
{"reason":"cooldown","remaining":2}
{"reason":"missing_status","statuses":["wind_stance"]}
{"reason":"unavailable","activeSkillId":"active_skill_id"}
```

`PlayerStatsMsg` 的状态字段是稳定状态码：`normal`、`in_battle`、`dead`、`banned`。

## 存档

存档类型是 `PlayerSave`，当前 JSON 字段：

```json
{
  "version": 5,
  "player_id": "tester",
  "story": {},
  "position": ["kaifeng_city", [0, 1]],
  "inventory": {},
  "money": 0,
  "potential": 20,
  "combat_exp": 0,
  "profile": {
    "gender": "unknown",
    "appearance": 5
  },
  "character": {
    "desc": "我出身于武学世家。",
    "innate": {
      "strength": 21,
      "agility": 22,
      "vitality": 20
    },
    "hp": 180,
    "max_hp": 180,
    "qi": 164,
    "max_qi": 124,
    "jing": 160
  },
  "hp": 180,
  "max_hp": 180,
  "qi": 164,
  "max_qi": 124,
  "jing": 160,
  "desc": "我出身于武学世家。",
  "innate": {
    "strength": 21,
    "agility": 22,
    "vitality": 20
  },
  "arts": {},
  "enabled": {}
}
```

当前存档版本为 `6`。开封内容完成了一次性资源 ID 迁移，不保留旧城市 ID 的兼容映射；载入更早版本时保留角色数值和仍存在的物品，但重置剧情状态与位置，避免旧任务、flag 和地图 ID 重新进入运行时。

保存内容：

- 玩家剧情状态：quest stages、flags、hidden NPCs。
- 当前地图和房间位置。
- 背包。
- 金钱。
- 潜能和实战经验。
- 角色描述、性别、容貌、先天属性和 HP/Qi/Jing 等长期资源状态。
- 已学武功，包括基础功和具体武功的等级与熟练度。
- 已启用武功，每个类型一门；基础功不启用。旧存档的 `prepared` 读取时并入 `enabled`（`enabled` 里已有的优先），写回时不再写 `prepared`。这次没有提升存档版本，因为版本号同时决定是否保留剧情状态。
- busy 队列和重伤状态是运行态，不保存；重启后清空。

加载流程：

1. server 使用 `default_player.yaml` 创建玩家。
2. `PersistActor` 先刷盘待写入队列，再从 `saves/tingfeng.sqlite`（`players` / `accounts` 表）读取玩家与账号记录；若表中尚无记录且遗留 `saves/<player>.json` / `saves/<player>.auth.json` 存在，则自动导入 SQLite 并生效。
3. 位置存在且仍指向有效房间时，同步修正新旧房间的玩家占位；旧存档没有位置时保留默认出生点。

dev reset 登录流程：

1. client 发送 `Login.password = "__dev_reset"`。
2. server 检查 `MUD_DEV_MODE`。
3. 通过 `PersistActor` 删除 `saves/tingfeng.sqlite` 中 `players`/`accounts` 对应该玩家的记录（并清理遗留 `.json`/`.auth.json`）。
4. 如果该玩家正在战斗，先释放被锁定的 NPC encounter。
5. 清理内存中的玩家、battle、story 和所有房间内的该玩家占位。
6. 用 `default_player.yaml` 创建同名玩家，不再加载旧存档。

保存与持久化管线（SQLite WAL + `PersistActor`）：

- 服务端运行期间使用独立 `Actor PersistState`（单一写连接，SQLite WAL 模式，`sql.migrate` 版本化 schema `players` 与 `accounts` 表）。
- 游戏主循环 `HubState` 执行动作或 tick 后只收集 `dirtyPlayers` 快照，通过异步非阻塞 `persistEnqueueSaves` 投递给 `PersistActor`，按 `player_id` 在内存中去重合并（coalescing），不阻塞房间/战斗处理。
- 定时每 2 秒触发一次异步批量事务落盘（单事务复用预编译 `INSERT ... ON CONFLICT DO UPDATE`），在显式手动存档（`{"other":"save"}`）、玩家断线、登出及服务关闭时执行同步屏障落盘与 WAL checkpoint。

## 当前未保存内容

以下内容属于运行态或静态世界配置，不存入数据库：

- 进行中的 battle 不保存。
- NPC 全局战斗锁、HP/Qi 运行态、死亡状态和复活倒计时不保存。
- 世界内容来自 YAML，每次 server 启动重新加载。

当前角色成长已保存武功等级/熟练度、潜能、实战经验和 HP/Qi/MaxQi。后续如果增加更复杂的门派贡献、装备耐久或属性点，需要继续沿用 `PlayerSave.version` 做迁移。
