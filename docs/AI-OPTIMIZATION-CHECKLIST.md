# AI 助手优化清单

> 写卡工作室 · AI Agent / 工具链 · 维护跟踪  
> 最后更新：2026-07-05

---

## 已完成 ✅

| ID | 问题 | 修复方式 | 涉及文件 |
|----|------|----------|----------|
| P0-1 | 任务模式 AI 未调工具时自动写入硬编码「姐姐」模板 | 禁用 `autoWriteNextTaskFile` 落盘；改为注入 `buildTaskToolRetryPrompt` 强制重试一轮 | `task.js`, `chat-runtime.js` |
| P0-2 | 工具失败时气泡被 `hidden`，用户看不到错误 | 失败时保留可见摘要，展示 `⚠ 文件操作失败` 及具体原因 | `chat-runtime.js` |
| P0-3 | 流式输出期间 `wsApplyText` 绕过 `assessFileQuality` 写入残缺文件 | 流式 chunk 不再落盘；`finishAssistantTurn` 不写文件；仅用户「停止」时 `allowPartial` 保存草稿 | `chat-runtime.js`, `project.js` |
| P1-1 | `limitTaskCalls` 错误目标文件仍加入执行队列 | 错误 path 改为 `skipped++` 跳过，不 `out.push` | `chat-runtime.js` |
| P2-1 | 「继续写」「下一个」等无法触发任务继续 | 扩展 `continueLike` 正则匹配 | `task.js` |
| P2-2 | Agent 循环 8 轮易中断 | `AGENT_MAX_ROUNDS` 8 → 12 | `chat-runtime.js` |

---

## 待办 / 已知限制 ⏳

| ID | 问题 | 建议方案 | 优先级 |
|----|------|----------|--------|
| P3-1 | 隐藏消息（工具结果）导致上下文膨胀 | 旧轮工具结果摘要压缩，或只保留最近 N 轮 | 中 |
| P3-2 | 线上 `dzmmxk.pages.dev` 调 API 需 CORS | Cloudflare Worker 反向代理，或用户自备 CORS 代理 | 中 |
| P3-3 | JSON / 块格式双轨，弱模型易用错 | 设置页增加「仅块格式」开关；或默认 prompt 强调长文必须用块 | 低 |
| P3-4 | `Im2.0` 块格式正则 `[a-z_]+` 不支持带点工具名 | 扩展 `parseToolCalls` 正则，或统一改名 `draw_image` | 低 |
| P3-5 | 生图完成后不更新任务清单进度 | 生图成功时 `syncTaskChecklist` 或单独勾选虚拟项 | 低 |
| ~~P3-7~~ | ~~对话补充已生成但进度不打钩~~ | ✅ 已修复：文件名模糊匹配 + 放宽质检 + 写入后 sync | 2026-07-05 |
| P3-6 | `===FILE:` 旧格式仅 `wsApplyText` 支持 | 迁入 `collectToolCalls` 或文档标注废弃 | 低 |

---

## 验证步骤（每次改 agent 后跑一遍）

- [ ] 设置 API → 拉取模型成功
- [ ] 任务填写 → 生成并发送 → AI 调用 `write_file` 写入第一个文件
- [ ] AI 只回复文字不写工具 → 应出现重试提示，**不应**出现无关默认人设
- [ ] 写入质量不达标（过短）→ 对话区可见失败原因，气泡不消失
- [ ] 回复「继续写」→ 进入下一任务文件
- [ ] 用户点「停止」→ 已生成部分内容可保存为草稿（`allowPartial`）
- [ ] 修改已有文件：`read_file` → `replace_in_file` 路径正常
- [ ] Im2.0 生图（若 API 支持 `/images/generations`）

---

## 工具协议速查（给模型 / 测试用）

| 场景 | 正确 |
|------|------|
| 新建完整文件 | `<<<TOOL:write_file>>>` 多行块 |
| 小改已有文件 | JSON `read_file` → `replace_in_file` |
| 任务清单模式 | 每轮只写 1 个锁定文件，等用户「继续」 |
| 生图 | JSON `{"tool":"Im2.0",...}` |

---

## 相关源码入口

```
publish/js/chat-runtime.js   # agent 循环、流式、发送
publish/js/chat-core.js      # 工具解析与执行
publish/js/task.js           # 任务意图、清单、守卫
publish/js/project.js        # 工作区读写、wsApplyText
publish/js/templates.js      # assessFileQuality、isTaskFileDone
publish/js/media.js          # Im2.0 生图
```
