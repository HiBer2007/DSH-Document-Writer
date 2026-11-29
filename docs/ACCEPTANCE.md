# ACCEPTANCE — 验收报告

> 对应 `docs/PLAN.md` 的 M1–M10、追加的 PDF/ppt 包装，以及 R1–R9。

## 结论

**通过。** 143 项测试全绿；12 阶段端到端测试跑通并产出 `verify-report.md`（PASS）与 `deliver/`；三个存量项目已迁移并留下对比报告；DSH 工作模式已安装，skill 库已被 DSH 目录识别；已适配 DSH 0.2.2-rc.5（list_agents 并入 tool-subagent-control、subagent 新配置、block 扁平 startActivation）；ppt-master 包装在真实 12 页项目上跑通；PDF 导出完成可选后端接入与失败路径验证；TUI 与 Desktop 均通过声明式 `preset-docwrite` 注册「文档工坊」，Desktop 另带 16 个封装工具、S8 硬门禁、只读 GUI 面板、项目归档/恢复、首次使用声明弹窗、发现更新时的右下角弹窗（立即更新/跳过此版本）、仅文档工坊会话显示的 5 级文档修改模式（3 含 2，4/5 高风险确认）、U 专用确认工具、模式 5 强制问询默认项、子代理核查后 block 等待接管、`docwrite_visual_check` 人工验收工具与用户确认后追加评审轮次的机制；所有自动审批返回模式等级、名称与 notice；工具只在「文档工坊」预设内注册，标准/极简模式不再受侵入；工具按当前会话工作区运行，GUI 面板汇总所有活会话工作区，CLI 与 skill 库打包在插件内；降重规则明确“词表只作线索”，并加入鱼八股、搭配错位与 AI 伪口语/伪对话腔屏蔽词表；许可证为 LGPL-3.0-only。

## 里程碑证据

| 里程碑 | 证据 |
| --- | --- |
| M1 文档定稿 | `docs/PLAN.md`、`WORKFLOW.md`、`SKILLS.md`、`rules/human-rubric.md`、`rules/machine-flavor.md` |
| M2 docx 读 | `test/docx.test.mjs`、`test/real-template.test.mjs`；真实模板 50 段 / 1 表可读 |
| M3 docx 写 / 填充 | `test/docx-ops.test.mjs`；真实模板封面 7 字段与旧产物逐项一致 |
| M4 扫描 / 建议 / 比对 | `test/scan.test.mjs`、`test/suggest.test.mjs`、`test/diff.test.mjs` |
| M5 状态机 / 确认点 / 循环 / 评审 | `test/project.test.mjs`；缺 U0 → 6；硬门禁 waive → 3；第 4 次回退 → 5；自评 → 3 |
| M6 作用域 / 素材后补 | `test/scope.test.mjs`、`test/sources.test.mjs` |
| M7 扩展机制 | `test/extensions.test.mjs`、`test/verify.test.mjs` |
| M8 pptx / 预览 | `test/pptx.test.mjs`、`test/preview.test.mjs`；真实 12 页 deck 可读；预览启停 |
| M9 三个存量项目 | `projects/*/migration-report.md`：规划书 7/7、简历 5/5、演讲 12 页 |
| M10 DSH 模式 / 端到端 | `test/e2e.test.mjs` 12 阶段 + verify PASS + deliver；`mode status` 已安装 |
| 追加 PDF | `test/pdf.test.mjs`；kit 接口单测 + 无后端 exit 4；本机未装后端，真实转换待装 |
| 追加 ppt 包装 | `test/ppt.test.mjs`；真实项目 `ppt build` 12 页 → 52,183 字节 PPTX |
| 追加 TUI 注册 | `test/mode.test.mjs`；`dsh --profile dsh-tui --dump-config` 含 `preset-docwrite`；内联 preset 与包解析通过 |
| 追加 Desktop | `test/desktop-plugin.test.mjs`、`test/desktop-plugin-runtime.test.mjs`；`/docwrite/presets` 返回 `docwrite resolved=true, broken=null`；`sidebar.panellist` 与 `main` 槽位 active；S8 前 docx 写入实测拒绝；`docwrite_visual_check` 验收结论实测；工具按会话工作区运行，工作区无 CLI 时用插件包内 `cli/`；无 `root` 的 `/docwrite/state` 聚合所有活会话工作区并标注 workspace，显式 `root` 只看一个；空工作区 `docwrite_init` 会把 `skills/` 复制到 `.dsh/skills` |
| 追加 归档 | `test/archive.test.mjs`、`test/desktop-plugin-runtime.test.mjs`；归档只写 `.run/panel.json`；`archive`/`unarchive` 可逆；`/docwrite/state` 带 `archived` 字段；`/docwrite/archive` 只接受 POST |
| 追加 声明/许可 | `test/desktop-plugin.test.mjs` 断言 client 含首次声明弹窗、preset 明确不因声明拒答；`LICENSE`（LGPL-3.0）、`COPYING`（GPL-3.0）、`NOTICE`、`DISCLAIMER.md`；版本 `1.4.1` |
| 兼容 DSH 0.2.2-rc.5 | `test/desktop-plugin-runtime.test.mjs` 验证 block 使用扁平 `startActivation`；实际 `/docwrite/presets` 返回 `resolved=true, broken=null`；预设移除已删除的 `list-agents` 子行 |
| 追加 检查更新 | `test/update.test.mjs`、`test/desktop-plugin-runtime.test.mjs`；版本比较、GitHub Release 解析、`updateAvailable`、403 错误、`/docwrite/update` 路由均有断言；右下角弹窗与 `/docwrite/update/apply` 由 client 断言覆盖 |
| 修复 工具作用域 | `test/desktop-plugin-runtime.test.mjs`；面板入口 0 工具 + 6 路由，预设入口 16 工具 + 1 门禁 + 0 路由；标准会话 `Tool.listTools` 不再出现 `docwrite_*` |
| 追加 文档修改模式 | `test/desktop-plugin-runtime.test.mjs`；`/docwrite/mode` 保存 1–5、非 docwrite 403、模式 4 自动验收、模式 5 U 自动通过、强制暂停模式 5 选默认项；client 断言 5 级、4/5 警告、`conversation.input.left` 槽与 `agentPreset` 门控 |
| 追加 U / block | `test/desktop-plugin-runtime.test.mjs`；`docwrite_u_confirm` 模式 5 自动通过且 notice 含等级/默认项、模式 1 询问；`docwrite_block` 低于 4 拒绝、子代理确认后写 blocked 并等待接管 |
| 追加 AI 伪口语屏蔽 | `test/scan.test.mjs`、`test/suggest.test.mjs`；49 条截图短对白全部命中 `aiColloquial`，正常“很直/很稳/比昨天重”不命中；`dimensions.aiColloquial`、`AI 伪口语` 信号、建议组均有断言 |
| 追加 降重 v2 | `test/scan.test.mjs`、`test/suggest.test.mjs`；鱼八股维度、结构线索、“词表只是线索”提示均有断言；`rules/ai-detection.md` 汇总 AI 率检测论文与边界 |
| 追加 约束契约 | `test/constraints.test.mjs`；`constraints init/template/check`；缺字段、重复 id、非法 priority、冲突缺 resolution 均有报错 |
| 追加 搭配错位 | `test/scan.test.mjs`；`af-collocation` 命中“值钱的追问”；`rules/human-rubric.md` 轴 2 第 11 类、`machine-flavor.md` §11、S6/S7 评审 focus、review/reduce skill 均已写入 |
| 追加 评审轮次 | `test/project.test.mjs`、`test/desktop-plugin-runtime.test.mjs`；3 轮后 open 被拒；非用户/空 quote/未到上限/有 open 评审均拒绝；用户确认 +1 后第 4 轮可开，总追加 2 轮后拒绝 |
| 追加 开源 | `README.md`、`LICENSE`、`.gitignore`；GitHub `HiBer2007/DSH-Document-Writer`，topics 含 `dsh-plugin` |

## R1–R9 对应

| 规则 | 落地 | 证据 |
| --- | --- | --- |
| R1 模型亲手 edit | CLI 无 `reduce --apply`；S7 以三轴评审为主门禁；修改率/检查点默认不设下限，只在项目显式配置时作可选过程保底 | `src/core/checks.mjs`、`test/project.test.mjs` |
| R2 用户深度参与 | 8 个 U 确认点；缺确认 exit 6；approve 必须 `--by user --quote` | `src/core/state.mjs` |
| R3 先降重后转换 | `compose` 要求 S7 done/waived/excluded；否则 exit 3 | `src/commands/misc.mjs`、`test/misc.test.mjs` |
| R4 废弃 Python | 新工具链零 Python 依赖；ppt-master 仅子进程调用 | `package.json` |
| R5 S0 可跳任意阶段 | `init --scope`、`scope set`；范围外标 excluded | `test/scope.test.mjs` |
| R6 素材后补 | `source declare/resolve/status`；后补标 stale | `test/sources.test.mjs` |
| R7 三味同除 | 三轴 rubric + 扫描代理分 + `human-review.json` 阈值检查 | `rules/human-rubric.md` |
| R8 独立评审 | `review open/submit`；reviewer 必须 subagent（S9 允许 cli）；自评 exit 3 | `src/core/review.mjs` |
| R9 评审轮次可追加但不可自批 | 每阶段默认 3 轮；用户确认后 `review extend`，最多 +2；模型不能自己加 | `src/core/review.mjs`、`test/project.test.mjs` |

## 命令清单（已实现）

```
init / status / next / approve / stage enter|done|waive|reopen|jump
review open|submit|status / verify / deliver / unblock
scope show|set / source add|declare|resolve|status
ext list|install|enable|disable / skills list|show / dispatch
docx read|inspect|fill|replace|md / pptx read|notes|fill / from-md
scan / suggest / diff / compose / constraints show|template|init|check
spec|outline|draft|reduce check / history / archive|unarchive / update
ppt init|import|validate|info|build|check
pdf <docx> [out.pdf] [--backend auto|kit|soffice]
preview start|status|stop / mode install|status|uninstall [--profile dsh-tui]
```

## 遗留项（非本次目标或环境依赖）

1. PDF 实际转换需要装可选后端：`npm i @deepseek-ai/libreoffice-kit`（约 199MB 引擎）或 LibreOffice。本机未装，只验证了失败路径与 kit 接口单测。
2. 真实 Word 打开验证建议人工做一次（写入只改 `<w:t>`，风险低但未自动化）。
3. `OLD/` 保持冻结；`vendor/ppt-master` 只读使用。
4. TUI `/preset` 与 Desktop 左侧栏「文档工坊」的最终视觉确认需要重启 TUI / 刷新页面后人工看一眼；注册、解析、路由、门禁与验收工具均已实测。
5. 开源仓库已推送；`projects/`、`OLD/`、`vendor/` 未进入仓库。

## 复验命令

```
npm test
node bin/docwrite.mjs status --project 职业生涯规划书
node bin/docwrite.mjs mode status
node bin/docwrite.mjs mode status --profile dsh-tui
node bin/docwrite.mjs skills list
node bin/docwrite.mjs scan draft.md --json
node bin/docwrite.mjs suggest draft.md --json
node bin/docwrite.mjs ppt build <ppt-master 项目> --dry-run
node bin/docwrite.mjs pdf <docx> out.pdf
# Desktop：在会话里安装 harness/docwrite-desktop 后
#   GET http://127.0.0.1:<port>/docwrite/presets
#   GET http://127.0.0.1:<port>/docwrite/state
```
