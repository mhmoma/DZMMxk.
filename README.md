# 写卡工作室

面向 SillyTavern / 酒馆等平台的 **AI 辅助角色卡创作工具**。填写任务表单、与 AI 对话协作，在工作区生成背景、角色、开场白、情景与对话等文件，并支持导出 YAML、JSON、工程包与 PNG 封面。

**在线体验：** https://dzmmxk.pages.dev

![写卡工作室主页](docs/screenshot-homepage.png)

## 功能概览

- **任务填写** — 作品名、卡片类型（单人 / 多人 / RPG / 生成器）、题材、写作深度、角色与规则等一键生成写作任务
- **AI 对话** — OpenAI 兼容 API，支持工具调用（`write_file`、`read_file`、`replace_in_file`、生图等），任务清单模式逐步产出文件
- **工作区** — 文件树 + 代码编辑 + 概览 / 世界书 / YAML / JSON 预览
- **导出** — YAML、JSON、ZIP 工程包、PNG 卡片图；支持导入 JSON 恢复项目
- **本地持久化** — 项目、对话与任务进度保存在浏览器 `localStorage`，无需后端

## 快速开始

### 在线使用

1. 打开 https://dzmmxk.pages.dev
2. 点击右上角 **⚙ 设置**，填写 API 地址与密钥
3. 点击 **拉取模型**，选择对话模型；图像模型默认 `dall-e-3`（可选）
4. 在左侧填写任务 → **生成并发送**，在对话区与 AI 协作完成写卡

> 部署在静态站点上时，API 需支持 **CORS** 或通过反向代理访问。本地调试建议使用带 CORS 的代理地址。

### 本地运行

应用为纯静态前端，入口目录为 `publish/`：

```bash
cd publish
npx serve .
# 或 python -m http.server 8080
```

浏览器访问提示的地址（如 `http://localhost:3000`），在设置中配置 API 即可。

### Cloudflare Pages 部署

| 项 | 值 |
|----|-----|
| 构建命令 | （留空） |
| 输出目录 | `publish` |

## 项目结构

```
DZMMxk/
├── publish/              # 可部署的静态站点（index.html + css + js）
│   └── js/               # 14 个功能模块（见下方）
├── docs/                 # 文档与截图
├── scripts/
│   └── merge-js.js       # 将拆分源文件合并为 publish/js 模块（维护用）
└── README.md
```

### JS 模块

| 文件 | 职责 |
|------|------|
| `core.js` | 配置、状态、存储、对话框 |
| `templates.js` | 内置模板、写作质量与任务文件判定 |
| `card.js` | 卡片组装、YAML 构建、校验 |
| `export.js` | PNG / ZIP / JSON 导出 |
| `project.js` | 工作区文件读写 |
| `todo.js` | 任务表单与生成 |
| `chat-core.js` | 工具解析与执行 |
| `chat-runtime.js` | Agent 循环、流式对话、发送 UI |
| `task.js` | 任务流程、清单、继续意图 |
| `editor.js` | 代码高亮编辑器 |
| `api.js` | OpenAI 兼容 API 客户端 |
| `media.js` | 图像生成（`/images/generations`） |
| `mobile.js` | 移动端布局切换 |
| `app.js` | 应用入口与事件绑定 |

修改源码后可在项目根目录执行 `node scripts/merge-js.js` 重新合并（若你维护拆分前的源文件）。

## 设置说明

| 配置项 | 说明 |
|--------|------|
| API 地址 | OpenAI 兼容端点，如 `https://api.openai.com/v1` |
| API 密钥 | 保存在本地浏览器，不会上传至本仓库 |
| 对话模型 | 通过「拉取模型」选择，或手动填写 |
| 图像模型 | 默认 `dall-e-3`，需 API 支持图像接口 |
| AI 助手规则 | 追加给模型的行为说明（可选） |

## 相关文档

- [AI 助手优化清单](docs/AI-OPTIMIZATION-CHECKLIST.md) — Agent / 工具链已知问题与验证步骤

## 许可

基于原 [DZMM 写卡工作室](https://github.com/mhmoma/DZMMxk.) 独立化改造：移除平台 `window.dzmm` 依赖，改为通用 OpenAI API + 本地存储，便于自建部署。
