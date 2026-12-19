# 3D 视觉小说 · Frontend

前端技术栈：Vite 8 + Three.js + React 19 + Tailwind CSS 4 + Zustand；当前已完成工程底座、typed API wrapper、启动时会话恢复、有限模式状态机/Zustand 与最小业务 UI（登录、大厅、占位漫游、对话、结局、错误重试），浏览器已跑通阶段一跨端最小闭环。API 客户端支持 Cookie 会话、按后端响应动态读取 CSRF Cookie 名并发送 CSRF 请求头。下一步 Three.js 漫游实施计划见 `plans/阶段一-工程底座与契约基线.md`。

## 环境要求

- Node 22.23.4、npm 10.9.9（见 `.nvmrc` 与 `package.json`）
- 本地开发：`cp .env.example .env`，真实 `.env` 不提交
- 默认 `VITE_API_BASE_URL=/api`，开发时由 Vite 代理转发到 `VITE_PROXY_TARGET`（默认 `http://localhost:3000`）

## 常用命令

```bash
npm ci
npm run dev           # 启动开发服务器
npm run build         # 生产构建
npm run preview       # 预览构建产物
npm run lint
npm run typecheck
npm run test
npm run verify        # lint + typecheck + api:check + test + build
```

## OpenAPI 类型生成

前端通过 `openapi.json` 契约快照生成 `src/api/schema.d.ts`，不手写重复 DTO：

```bash
# 1. 在 backend 执行 npm run openapi:generate，再将 backend/openapi.json 同步到本目录 openapi.json
# 2. 生成并校验类型
npm run api:generate
npm run api:check
```

`verify` 已包含 `api:check`，生成文件与契约不一致会失败。

实施计划与验收清单见 `plans/阶段一-工程底座与契约基线.md`。
