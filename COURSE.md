# RedPacket 智能合约 学习手册

> **本文档是这个学习项目的唯一真相源** —— 进度、知识、决策、勘误,一切都在这里。
> 每节课结束后由 AI 助手更新。

---

## 📋 项目概览

| 项 | 值 |
|---|---|
| **目标** | 实现微信红包式合约(发/抢/退),作为 Solidity 入门实战 |
| **技术栈** | Foundry (forge + cast + anvil), Solidity ^0.8.20 |
| **工作目录** | `/Users/twh/Projects/RedPacket/` |
| **课程开始** | 2026-05-07 |
| **最后更新** | 2026-05-08 |

---

## 🤝 工作方式约定

- **讲解走在代码前面** —— 先解释为什么,再写代码
- **一步一停** —— 每完成一个概念/模块就停下,等用户提问/继续
- **AI 不替用户写代码** —— 用户自己敲,AI 只指导和检查
- **错就是教学时机** —— 写错的代码比直接抄正确版本学得多
- **每节课结束后 AI 更新本文档**

---

## 📊 进度总览

| Lesson | 主题 | 状态 | 完成日期 |
|---|---|---|---|
| 0 | 环境搭建 | ✅ | 2026-05-07 |
| 1 | 概念地基 + 空合约 | ✅ | 2026-05-07 |
| 2 | struct + mapping + 状态变量 | ✅ | 2026-05-07 |
| 3 | events + createPacket | ✅ | 2026-05-08 |
| 4 | claimPacket + 随机数 + 重入安全 | ✅ | 2026-05-08 |
| 5 | refund + getPacketInfo + review | ✅ | 2026-05-08 |
| 6 | Foundry 测试 | ✅ | 2026-05-08 |
| 7 | 本地部署 + cast 实操 | ✅ | 2026-05-08 |
| 8 | Sepolia 测试网部署 | ✅ | 2026-05-08 |

**当前合约状态**: [src/RedPacket.sol](src/RedPacket.sol) — 支持发红包、抢红包、过期退款、查询红包信息;[test/RedPacket.t.sol](test/RedPacket.t.sol) 13 个测试通过;已在 anvil 本地链用 `forge create` + `cast` 完成端到端实操;已部署到 Sepolia 并完成 create/claim/revert 实操。

---

## 📚 已学知识(按主题速查)

### A. 区块链 / Solidity 基础

#### 智能合约 ≠ 普通程序(3 大本质差别)
| | 普通程序 | 智能合约 |
|---|---|---|
| 可改性 | 随时可改 | 部署即固化(默认不可改) |
| 执行环境 | 你的服务器 | 全网节点同步执行,共识结果才算数 |
| 调用门槛 | 你决定谁能用 | 任何人都能发交易调它 |

> 类比:**合约 = 公证处广场上的石碑**,代码刻上去,谁付费都能让它执行,所有人都能读。

#### 账户类型
- **EOA**: 有私钥,能主动发交易(MetaMask 等钱包)
- **合约账户**: 有代码,**没**私钥,只能被动执行
- 共同点: 都有 `0x` 开头地址、ETH 余额、nonce
- ⚠️ 合约**不能主动**做事,每次执行都被一笔交易"叫醒"

#### EVM
- 每个以太坊节点都跑的"虚拟 CPU"
- 256 位栈式虚拟机,确定性执行(共识需要)
- 每个操作码消耗多少 gas 是写死的

#### 交易 + Gas
- **交易**: 由 EOA 私钥签名的、修改链状态的请求
- **读链**(view 函数): 不需要交易,免费、即时
- **gas 直观感受**: 写一个状态变量首次 ≈ 22000 gas,读 ≈ 100-2100 gas

### B. .sol 文件三件套

```solidity
// SPDX-License-Identifier: MIT      ← solc 强制要求,必须用 // 注释
pragma solidity ^0.8.20;             ← ^ 表 ≥0.8.20 < 0.9.0
contract MyContract { }              ← 链上有地址、有余额、不可改的实体(不是 class)
```

#### Solidity 0.8 关键变化
- **内置整数溢出检查**(里程碑级安全改进)
- 0.8.4+ 支持 custom error(比 `require + string` 省 gas;入门项目暂不用)

### C. 数据存储位置:storage / memory / calldata

| 位置 | 比喻 | 寿命 | 谁用 |
|---|---|---|---|
| **storage** | 硬盘 | 永久(链上) | 状态变量,SLOAD/SSTORE |
| **memory** | 内存 | 函数执行期间 | 函数内临时变量 |
| **calldata** | 只读入参 | 一次调用 | 函数入参,只读、最省 gas |

#### 状态变量
- 写在合约内、函数外,永久存在 storage
- 每个变量占一个或共享一个 32 byte slot

#### 可见性 4 选 1
| | 谁能调? | 状态变量 | 函数 |
|---|---|---|---|
| **public** | 内+外 | ✓ 自动生成 getter | ✓ |
| **private** | 仅本合约 | ✓ | ✓ |
| **internal** | 本合约+子合约 | ✓ | ✓ |
| **external** | 仅外部调用 | ✗ | ✓ 最省 gas |

> ⚠️ **链上 private 不是真私密** —— 只阻止合约内部调用,人肉读链(`cast storage`)还是读得到。

### D. struct 和 mapping

#### struct
- 字段打包成新类型(语义跟 Go/Rust 类似)
- 字段顺序影响 storage packing(优化点见 G 节)

#### mapping(三个反直觉点)
1. **不可遍历** —— 没有 `for ... in`
2. **不存在的 key 返回零值** —— `m[unknown]` 不报错,返回类型默认值
3. **不知道 size** —— 没有 `m.length`

#### "struct 内嵌 mapping" 坑
- 这个 struct **只能存在 storage**,不能 `memory MyStruct`、不能 `return MyStruct`
- 0.6+ 之后:`public mapping(K => StructWithMapping)` **能编译过**,auto-getter 跳过 mapping/动态数组字段,返回 tuple
- 0.5 时代会编译失败(已修复)

#### Storage slot 布局
- storage = 256 位 key → 32 byte value 的大键值表
- 状态变量按声明顺序从 slot 0 开始分配
- mapping 在 slot N: 真实数据存在 `keccak256(key, N)` 的位置(slot N 本身只是占位符)
- struct 字段从给定 slot 开始连续分配,小字段(bool, address)可与同槽其他字段打包
- **storage packing 优化**: 把 bool 紧跟 address 后声明,可共槽,省一次 SSTORE ≈ 22000 gas

### E. 函数

#### 声明语法
```
function 名字(入参) [可见性] [修饰符] [returns(出参)] {
    函数体
}
```

#### 函数可见性 vs gas
| | gas | 用途 |
|---|---|---|
| `external` | 最省 | 入口函数(纯外部调) |
| `public` | 略费(参数复制到 memory) | 内外都用 |
| `internal` | n/a | 内部+子合约 |
| `private` | n/a | 严格内部 |

#### `payable` 修饰符
- 没 payable → 调用方附带 ETH 会 revert
- 有 payable → `msg.value` 才有意义

#### returns(命名 vs 匿名)
- **命名**: `returns (uint256 id)` + `id = X;`(可省 return,ABI 里有名字)
- **匿名**: `returns (uint256)` + `return X;`

#### 三个最常用全局变量
| 变量 | 含义 | 单位 |
|---|---|---|
| `msg.sender` | 直接调用方地址(注意是最近一层,不是发起者) | address |
| `msg.value` | 调用附带的 wei 数量 | wei (1 ETH = 10¹⁸ wei) |
| `block.timestamp` | 当前区块 Unix 秒 | 秒 |

> ⚠️ `block.timestamp` 矿工可微调 ±15s;**不能用作高精度计时或随机数源**。

#### `require` + reason string
- `require(条件, "reason");` 失败时整个交易 revert,返还剩余 gas
- reason string 占字节码,主流缩到 6-15 字符

#### `++X` vs `X++`(0 陷阱)
- **永远用 `++X`**(前置自增)
- `X++` 先返 0 再加 1 → 第一个红包 id 会是 0,与"key 不存在"无法区分
- `++X` 先加 1 再返 → 第一个红包 id 是 1,正确

#### `Packet storage p = packets[id]` —— 引用 vs 拷贝
| | storage 引用 | memory 拷贝 |
|---|---|---|
| 物理意义 | 链上原数据的"快捷方式" | 数据的独立拷贝 |
| 修改 p 影响 | **直接改链上** | 只改拷贝,链上不变 |
| 含 mapping 的 struct | ✓ 必须用 | ✗ 编译错误 |

`storage` 关键字必须显式写,不能省。

### F. Events

#### 概念
- event = 合约向链上日志区广播的结构化消息
- 跟状态变量是**两块独立存储**,**合约自己读不到自己 emit 的 event**
- 比写状态便宜 50-100 倍(emit ~375 + ~256/32B vs SSTORE 22000)

#### 谁会读
- 前端(React + ethers.js / wagmi)
- 索引器(The Graph / subgraph)
- 区块浏览器(Etherscan)
- 审计/排错

#### 语法
```solidity
event Foo(address user, uint256 amount);   // 声明
emit Foo(msg.sender, 100);                  // 触发
```
- `emit` 关键字必填(0.4.21+)
- 参数顺序必须匹配声明

#### `indexed` 关键字
- 标 indexed 的字段成为 "topic",可被节点索引/过滤
- **每个 event 最多 3 个 indexed**
- 经验法则: ID + 主体地址 indexed,金额/计数不 indexed
- indexed 的 string/bytes 会被哈希(可匹配但取不回原文)

### G. Foundry 工具链

| 命令 | 作用 |
|---|---|
| `forge build` | 编译合约 → out/ |
| `forge build --force` | 强制重新编译 |
| `forge test` | 跑 test/ 里所有 .t.sol |
| `forge test -vvv` | 三个 v 看 trace,四个 v 看 storage |
| `forge inspect <合约名> storageLayout` | 看状态变量 slot 分布 |
| `forge fmt` | 格式化代码(类似 prettier) |
| `forge init [.] [--force]` | 创建项目(--force 用于非空目录) |
| `cast` | 跟链交互的瑞士军刀 |
| `anvil` | 本地秒出块的假以太坊链 |

#### 项目结构
```
RedPacket/
├── foundry.toml       ← 配置
├── lib/forge-std/     ← 测试库(git submodule)
├── src/               ← 业务合约 .sol
├── test/              ← 测试 .t.sol
├── script/            ← 部署脚本 .s.sol
└── out/               ← 编译产物(ABI+bytecode,git ignore)
```

#### 编译产物 `out/X.sol/X.json` 关键字段
- **abi**: 对外接口(`stateMutability` / `indexed` / `outputs`)
- **bytecode.object**: 部署时上链的字节码

### H. 随机数 / 重入 / 转账安全

#### 链上没有真随机
- 所有节点必须对同一笔交易算出同一结果,所以合约不能使用每个节点各自生成的真随机。
- `keccak256(block.timestamp, block.prevrandao, msg.sender, ...)` 只能得到**伪随机**,适合教学 demo,不适合高价值抽奖/赌场/NFT 稀有度。
- `block.timestamp` 可被验证者小幅影响;适合做过期时间等粗粒度判断,不适合作为公平随机源。
- 生产级随机应考虑 Chainlink VRF 或 commit-reveal。

#### 二倍均值红包算法
- 最后一份直接返回全部 `remainAmount`。
- 非最后一份在 `1..maxAmount` 里伪随机。
- `maxByAverage = remainAmount * 2 / remainCount` 控制随机上限接近二倍均值。
- `maxByReserve = remainAmount - (remainCount - 1)` 保证后面每人至少还能拿 `1 wei`。

#### CEI 模式
- **Checks**: 先 `require` 校验权限、时间、余额、是否重复领取。
- **Effects**: 再更新本合约状态,例如 `claimed = true`、扣余额、关闭红包。
- **Interactions**: 最后才 `call` 转 ETH。
- 核心原因: 外部转账可能触发接收方合约代码,恶意合约可在收款时重入调用本合约。

#### `transfer` / `send` / `call`
| 方法 | 失败行为 | gas | 当前建议 |
|---|---|---|---|
| `transfer` | 自动 revert | 固定 2300 | 不推荐 |
| `send` | 返回 false | 固定 2300 | 不推荐 |
| `call` | 返回 success | 灵活 | 推荐,但必须配合 CEI |

标准写法:
```solidity
(bool success, ) = payable(msg.sender).call{value: amount}("");
require(success, "Transfer failed");
```

### I. Foundry 测试

#### 测试文件结构
- 测试文件放在 `test/*.t.sol`。
- 测试合约继承 `forge-std/Test.sol`。
- `setUp()` 每个测试前都会重新执行,保证测试隔离。
- 函数名以 `test` 开头会被 Foundry 自动运行。

#### 本项目已用 cheatcodes
| Cheatcode | 作用 |
|---|---|
| `vm.expectRevert(bytes("reason"))` | 期待下一次合约调用 revert |
| `vm.prank(addr)` | 让下一次调用的 `msg.sender` 变成 addr |
| `vm.deal(addr, amount)` | 设置地址余额 |
| `vm.warp(timestamp)` | 修改测试环境 `block.timestamp` |

#### 测试合约收 ETH
- 如果测试合约作为红包创建者接收退款,必须加:
```solidity
receive() external payable {}
```
- 否则 `refund()` 里的 `call` 会失败并 revert `"Refund failed"`。

### J. 本地部署与 cast

#### 命令分工
| 命令 | 作用 |
|---|---|
| `anvil` | 启动本地链 |
| `forge create ... --broadcast` | 部署合约到链上 |
| `cast call` | 只读调用,不改状态,不需要私钥 |
| `cast send` | 发交易,会改状态,需要私钥 |
| `cast rpc evm_increaseTime` + `evm_mine` | 本地链快进时间 |

#### 本地实操记录
- anvil RPC: `http://127.0.0.1:8545`
- Chain ID: `31337`
- 部署者 account 0: `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`
- 实操合约地址: `0x5FbDB2315678afecb367f032d93F642f64180aa3`
- 完成流程:
  - `packetIdCounter()` 初始返回 0
  - `createPacket(10, 86400)` 附带 `1 ether` 成功,`packetIdCounter()` 变 1
  - `getPacketInfo(1)` 显示总金额 `1e18`,剩余份数 10,active=true
  - account 1 调 `claimPacket(1)` 成功,剩余金额减少,剩余份数变 9
  - account 1 再次领取 revert `"Already claimed"`
  - `evm_increaseTime 86400` + `evm_mine` 后,创建者 `refund(1)` 成功
  - 最终 `remainAmount=0`,`remainCount=0`,`isActive=false`

### K. 公开测试网部署准备

#### 测试网选择
- 应用/合约开发默认选 **Sepolia**。
- Hoodi 主要面向验证者、质押和协议升级测试。
- Holesky 已不作为应用开发默认选择。

#### Sepolia 和 anvil 的区别
| | anvil 本地链 | Sepolia 测试网 |
|---|---|---|
| 运行位置 | 本机 | 公开网络 |
| ETH | 启动自带假 ETH | 需要 faucet 领取 Sepolia ETH |
| RPC | `http://127.0.0.1:8545` | Alchemy/Infura/QuickNode 等 RPC |
| 可见性 | 只在本机 | 可在 Sepolia Etherscan / Blockscout 查看 |
| 状态 | 可重启丢弃 | 公共链上持久存在 |

#### 部署前需要准备
1. 一个**只用于测试网**的钱包,不要用主钱包。
2. 一点 Sepolia ETH,通过官方/基础设施商 faucet 领取,不要购买测试币。
3. 一个 Sepolia RPC URL,例如 Alchemy / Infura / QuickNode。
4. `.env` 保存敏感配置:
```env
SEPOLIA_RPC_URL=...
PRIVATE_KEY=...
```
5. 确认 `.env` 已被 `.gitignore` 忽略,私钥不能提交到 git。

#### 推荐部署命令形态
```shell
source .env
forge create src/RedPacket.sol:RedPacket \
  --rpc-url $SEPOLIA_RPC_URL \
  --private-key $PRIVATE_KEY \
  --broadcast
```

#### 后续实操顺序
1. 用 `cast balance <address> --rpc-url $SEPOLIA_RPC_URL` 检查 Sepolia ETH。
2. 用 `forge create ... --broadcast` 部署合约。
3. 用 `cast call` 查 `packetIdCounter()`。
4. 用 `cast send --value` 调 `createPacket`。
5. 用第二个测试账户调 `claimPacket`。
6. 在 Sepolia 区块浏览器查看交易、event、合约地址。

#### Sepolia 实操记录
- 部署钱包: `0x9283ec59d1f4b3B5Ec6513f33E940d791FCe358F`
- Sepolia 合约地址: `0xF7D91B02624B296e1eA880B9816bd76d8aC06A53`
- 合约浏览器: https://sepolia.etherscan.io/address/0xF7D91B02624B296e1eA880B9816bd76d8aC06A53
- 部署交易: `0xf5a3f2990dbe727ac589b345adb953d1f28f8dbf9741be2b60b43461b8abf34e`
  - https://sepolia.etherscan.io/tx/0xf5a3f2990dbe727ac589b345adb953d1f28f8dbf9741be2b60b43461b8abf34e
- 创建红包交易: `0xb46f86da9a3472a2f8bc47853c3e1b84a1d90f764ee388b245ce4a1e43f4ee76`
  - https://sepolia.etherscan.io/tx/0xb46f86da9a3472a2f8bc47853c3e1b84a1d90f764ee388b245ce4a1e43f4ee76
- 领取红包交易: `0xb558e82a403ffed6f7a1fe4fcbe33c9be9bb07851462993b8f17204b2fa7c0fb`
  - https://sepolia.etherscan.io/tx/0xb558e82a403ffed6f7a1fe4fcbe33c9be9bb07851462993b8f17204b2fa7c0fb

#### Sepolia 实操命令
```shell
source .env
cast balance 0x9283ec59d1f4b3B5Ec6513f33E940d791FCe358F \
  --rpc-url $SEPOLIA_RPC_URL \
  --ether
```

```shell
forge create src/RedPacket.sol:RedPacket \
  --rpc-url $SEPOLIA_RPC_URL \
  --private-key $PRIVATE_KEY \
  --broadcast
```

```shell
export SEPOLIA_RED_PACKET=0xF7D91B02624B296e1eA880B9816bd76d8aC06A53
cast call $SEPOLIA_RED_PACKET "packetIdCounter()(uint256)" \
  --rpc-url $SEPOLIA_RPC_URL
```

```shell
cast send $SEPOLIA_RED_PACKET "createPacket(uint256,uint256)(uint256)" 10 86400 \
  --value 0.001ether \
  --rpc-url $SEPOLIA_RPC_URL \
  --private-key $PRIVATE_KEY
```

```shell
cast call $SEPOLIA_RED_PACKET \
  "getPacketInfo(uint256)(address,uint256,uint256,uint256,uint256,uint256,bool)" \
  1 \
  --rpc-url $SEPOLIA_RPC_URL
```

```shell
cast send $SEPOLIA_RED_PACKET "claimPacket(uint256)" 1 \
  --rpc-url $SEPOLIA_RPC_URL \
  --private-key $PRIVATE_KEY
```

```shell
# 预期失败: execution reverted: Already claimed
cast send $SEPOLIA_RED_PACKET "claimPacket(uint256)" 1 \
  --rpc-url $SEPOLIA_RPC_URL \
  --private-key $PRIVATE_KEY
```

#### Sepolia 验证结果
- `cast balance --ether` 返回约 `0.049944733962124368` Sepolia ETH。
- `packetIdCounter()` 部署后返回 `0`,创建红包后返回 `1`。
- 创建红包后 `getPacketInfo(1)`:
  - creator: `0x9283ec59d1f4b3B5Ec6513f33E940d791FCe358F`
  - totalAmount: `1000000000000000`
  - remainAmount: `1000000000000000`
  - totalCount: `10`
  - remainCount: `10`
  - isActive: `true`
- 领取红包后 `getPacketInfo(1)`:
  - remainAmount: `858243454966270`
  - remainCount: `9`
  - isActive: `true`
- 同地址重复调用 `claimPacket(1)` 正确 revert: `"Already claimed"`。
- `refund(1)` 暂未在 Sepolia 实操:当前红包 duration 为 1 天,公开测试网不能像 anvil 一样快进时间。

---

## 📖 课程历程(按节回顾)

### Lesson 0 — 环境搭建 ✅ (2026-05-07)
- 装 Foundry 1.7.0,通过 foundryup 自动拉二进制
- `forge init . --force`,清理 Counter 模板
- `forge test` 看到绿色,确认工具链就绪

### Lesson 1 — 概念 + 空合约 ✅ (2026-05-07)
- **Part A**: 概念地基(智能合约 / 账户 / EVM / 交易+gas)
- **Part B**: 写空合约 [src/RedPacket.sol](src/RedPacket.sol)
- **Part C**: `forge build` 编译,看 ABI 是 `[]`,bytecode 不空
- 思考题留: 为什么空合约也有 bytecode?(部署器 + 运行时)

### Lesson 2 — struct + mapping + 状态变量 ✅ (2026-05-07)
- **Part A**: storage/memory/calldata,可见性,struct,mapping,内嵌 mapping 坑
- **Part B**: 用户写 `struct Packet` + `private packets` + `public packetIdCounter`
  - 用户实测 `public packets` —— **编译过了**,**推翻了我的"会报错"预测**(0.6+ 已修复)
- **Part C**: `forge inspect` 看 storage layout
  - packets → slot 0(mapping 占位符,真实数据在哈希位置)
  - packetIdCounter → slot 1

### Lesson 3 — events + createPacket ✅ (2026-05-07 → 2026-05-08)
- **Part A**: events 概念 + indexed 用法
- **Part B**: 用户写 3 个 events
  - 第一版漏了 `PacketCreated` 的 `amount` 字段 → 改正
  - 用户用 `PacketExpired`,我建议改 `PacketRefunded`(因为 event 是 refund() 触发,不是过期触发)
- **Part C**: createPacket 函数概念地基(可见性 / payable / returns / msg.* / require / `++X` / storage in body)
- **Part D**: 用户写 createPacket
  - 第一版漏了 `returns`、把 `packetIdCounter` 改回 `private`、events 位置不对、emit 缩进异常
  - 改正后全部通过
- **Part E**: `forge build` 通过,ABI 验证 createPacket(payable) + packetIdCounter() 自动 getter + 3 个 events

### Lesson 4 — claimPacket + 随机数 + 重入安全 ✅ (2026-05-08)
- **Part A**: 讲链上没有真随机,`block.timestamp`/`block.prevrandao` 只能做教学级伪随机。
- **Part B**: 用户写 `_randomAmount`,采用二倍均值 + 为后续领取者保留 `1 wei` 的规则。
- **Part C**: 讲重入攻击和 CEI,强调转 ETH 前必须先更新本合约状态。
- **Part D**: 用户写 `claimPacket`,实现检查活跃/未过期/有剩余/未领取,再扣状态,最后 `call` 转账。
- **Part E**: 讲 `transfer` / `send` / `call`,采用 `call + require(success)`。
- **Part F**: `forge build` 通过,ABI 验证 `claimPacket(uint256)` 出现,`_randomAmount` 不出现。

### Lesson 5 — refund + getPacketInfo + review ✅ (2026-05-08)
- **Part A**: 用户写 `refund`,限制创建者、过期后、有余额才能退。
- **Part B**: 退款同样采用 CEI: 先保存金额,再清零状态并关闭红包,最后 `call` 退款。
- **Part C**: 用户写 `getPacketInfo`,返回普通字段,不返回 struct 内部的 `claimed mapping`。
- **Part D**: 复习 mapping 默认值: 查询不存在 `packetId` 会返回零值字段,不是自动报错。

### Lesson 6 — Foundry 测试 ✅ (2026-05-08)
- **Part A**: 创建 [test/RedPacket.t.sol](test/RedPacket.t.sol),学习 `setUp()`、`assertEq`、payable 调用 `{value: ...}`。
- **Part B**: 测 `createPacket` 成功和 4 个失败路径。
- **Part C**: 测 `claimPacket` 成功、重复领取、过期领取、抢完后领取。
- **Part D**: 测 `refund` 成功、非创建者、未过期、已抢完。
- **Part E**: 解决测试合约无法接收退款的失败: 增加 `receive() external payable {}`。
- **结果**: `forge test` 13 个测试全部通过。

### Lesson 7 — 本地部署 + cast 实操 ✅ (2026-05-08)
- **Part A**: 启动 `anvil`,识别本地账户、私钥、RPC、chain id。
- **Part B**: 用 `forge create ... --broadcast` 部署合约;第一次 dry run 提醒需要 `--broadcast`。
- **Part C**: 用 `cast call` 读取 `packetIdCounter()` 和 `getPacketInfo(1)`。
- **Part D**: 用 `cast send` 调 `createPacket` 并附带 `--value 1ether`。
- **Part E**: 用 account 1 调 `claimPacket(1)`,再验证重复领取 revert `"Already claimed"`。
- **Part F**: 用 `cast rpc evm_increaseTime` + `evm_mine` 快进时间,再由创建者 `refund(1)`。
- **结果**: 本地链端到端验证成功,最终红包状态 `remainAmount=0`,`remainCount=0`,`isActive=false`。

---

## 🎯 关键决策记录

| 决策 | 理由 | 日期 |
|---|---|---|
| 用 Foundry,不用 Hardhat/Remix | 业内主流;Solidity 写测试;速度快 | 2026-05-07 |
| 节奏一步一停 | 用户学习偏好 | 2026-05-07 |
| AI 不替用户写代码 | 用户主动提出,主动学习 | 2026-05-07 |
| struct 改名为 `Packet` | 避免与 contract 同名 | 2026-05-07 |
| `packets` 用 `private` | API 一致性(读取统一走自定义 getter) | 2026-05-07 |
| `packetIdCounter` 用 `public` | 给前端免费的"红包总数"查询接口 | 2026-05-07 |
| event 命名 `PacketRefunded`(非 PacketExpired) | event 由 `refund()` 触发,语义对齐 | 2026-05-08 |
| `require + string`(非 custom error) | 入门项目优先打好 require 基础 | 2026-05-08 |
| 随机数用教学级伪随机 | 入门项目理解链上随机限制,不引入 VRF 复杂度 | 2026-05-08 |
| 转账统一用 `call` + CEI | 现代 Solidity 推荐方式,同时教学重入安全 | 2026-05-08 |
| `getPacketInfo` 自定义 getter | `packets` private 且 struct 含 mapping,外部只返回普通字段 | 2026-05-08 |
| 测试先覆盖核心路径,暂不测 events | 先掌握 Foundry 基础和行为测试,event 测试以后补 | 2026-05-08 |

---

## 🐛 知识勘误(AI 自我修正记录)

### 1. `public + struct 含 mapping` 是否报错
- **AI 之前断言**: 编译报错
- **实测(0.8.x)**: 编译通过,auto-getter 自动跳过 mapping/动态数组字段,返回 tuple
- **历史**: 0.5 时代报错,0.6+ 已修复
- **教训**: 涉及 Solidity 编译器具体行为,**先建议实测,不要凭印象下断言**

---

## 📝 当前合约结构

[src/RedPacket.sol](src/RedPacket.sol) 当前长这样:

```
contract RedPacket {
    struct Packet { ... 8 字段(creator/total/remain/total/remain/expireTime/isActive/claimed mapping) }
    
    mapping(uint256 => Packet) private packets;
    uint256 public packetIdCounter;
    
    event PacketCreated(packetId, creator, count, amount);
    event PacketClaimed(packetId, claimer, amount);
    event PacketRefunded(packetId, creator, amount);
    
    function createPacket(uint256 count, uint256 duration) external payable returns (uint256) {
        // 3 个 require 校验
        // ++packetIdCounter,Packet storage 引用
        // 填 8 个字段
        // emit PacketCreated
        // return packetId
    }

    function claimPacket(uint256 packetId) external {
        // Checks: active / not expired / has remaining / not claimed
        // Effects: mark claimed, reduce remainAmount/remainCount, maybe close
        // Interactions: call claimer
        // emit PacketClaimed
    }

    function refund(uint256 packetId) external {
        // Checks: active / creator only / expired / has funds
        // Effects: zero remainAmount/remainCount, close packet
        // Interactions: call creator
        // emit PacketRefunded
    }

    function getPacketInfo(uint256 packetId) external view returns (...) {
        // return creator,totalAmount,remainAmount,totalCount,remainCount,expireTime,isActive
    }
}
```

**ABI 当前包含**:
- `createPacket(uint256, uint256) payable returns (uint256)`
- `claimPacket(uint256) nonpayable`
- `refund(uint256) nonpayable`
- `getPacketInfo(uint256) view returns (address,uint256,uint256,uint256,uint256,uint256,bool)`
- `packetIdCounter() view returns (uint256)` ← 自动生成
- 3 个 events

---

## 🚀 下一步:课程收尾 / 进阶方向

当前入门项目主线已完成。建议下一次做一次总复盘,然后从下面方向选一个继续:

| 方向 | 内容 |
|---|---|
| A | 重构错误处理: `require string` → custom errors,比较 gas |
| B | 增加 event 测试: `vm.expectEmit` |
| C | 增加安全测试: 恶意合约重入攻击测试 |
| D | Sepolia 测试网部署: RPC、faucet、`.env`、公开浏览器查看 |
| E | 增加部署脚本: `script/Deploy.s.sol` |
| F | 做一个最小前端: wagmi/viem 连接 anvil 或 Sepolia 调合约 |

### 当前应能口头回答
- `storage` / `memory` / `calldata` 的区别是什么?
- 为什么 struct 里有 mapping 时不能整体 return?
- 为什么链上没有真随机?`block.timestamp` 有什么风险?
- 重入攻击怎么发生?CEI 怎么防?
- `call` 转 ETH 为什么要检查 `success`?
- Foundry 里 `vm.prank` / `vm.deal` / `vm.warp` 分别做什么?
- `cast call` 和 `cast send` 的区别是什么?

---

## 🔗 资源链接

- Solidity 官方文档: https://docs.soliditylang.org
- Foundry Book: https://book.getfoundry.sh
- The DAO 黑客 2016 复盘: https://en.wikipedia.org/wiki/The_DAO

---

## ✏️ 文档维护规则(给 AI 的)

每次对话中,以下情况发生时**主动更新本文档**:

1. **每节课结束后**:
   - 进度总览表加 ✅ + 日期
   - 课程历程加新节回顾
   - 当前合约结构更新
   - 下一步预览刷新

2. **重大概念学完后**:
   - "已学知识" 区加新主题或补充

3. **决策(命名 / 可见性 / 架构)做出时**:
   - 关键决策记录区加一行

4. **AI 预测错误被实测推翻时**:
   - 知识勘误区加一条
