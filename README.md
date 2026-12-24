# 3D 视觉小说 · Frontend

前端技术栈：Vite 8 + Three.js + React 19 + Tailwind CSS 4 + Zustand；当前已完成工程底座、typed API wrapper、启动时会话恢复、有限模式状态机/Zustand、最小业务 UI（登录、大厅、对话、结局、错误重试）、Three.js 漫游层（程序化场景、Pointer Lock 第一人称、包围盒碰撞、触发区判定）与跨地点切换（`GET /api/locations` + 漫游面板“前往其他地点”），四地点正式内容（v2.3.0，校园 + 图书馆/旧教学楼/天台）与程序化布局几何、低模 GLB 道具已落地并跑通双结局；大厅展示碎片图鉴（已收集/未收集）与各地点触发区探索进度，图鉴失败时显示错误码与重试。本地联调请使用 `http://localhost:5173`（与后端 `CORS_ORIGIN` 一致），登录与写请求均要求同源。API 客户端支持 Cookie 会话、按后端响应动态读取 CSRF Cookie 名并发送 CSRF 请求头。实施记录见 `plans/阶段二-3D可漫游.md` 与 `plans/阶段三-剧情闭环.md`。

文档索引与阶段状态总表见 [`docs/README.md`](docs/README.md)（阶段一~六设计说明与 `plans/` 方案/验收记录逐一对应）。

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

## 3D 漫游层（阶段二）

`src/three/` 只负责渲染与输入，不做任何剧情判定：

- `layout.ts`：布局类型、玩家尺寸常量、`collectSolids`、`checkLayoutSupport`（仅支持后端布局 `schemaVersion = 1` 与 `box` 几何，其他显式拒绝且不抛异常）、`layoutFingerprint`（布局内容指纹，同 id 同版本但内容变化也会重建漫游场景）。
- `collision.ts`：纯函数 `overlapsPlayerHeight` / `isBlocked` / `resolveCircleSolids` / `moveWithCollision`（圆脚印对 AABB，按 `MAX_SUBSTEP` 子步推进防止穿薄墙）。
- `trigger.ts`：纯函数 `isInsideZone` / `findActiveZone`。
- `movement.ts`：纯函数 `clampFrameDelta`（异常或超长帧截断到 0.1s，防瞬移）、`applyLook`（俯仰限幅）、`computeMoveDelta`（按 yaw 计算方向并归一）。
- `scene.ts`：`buildScene` 按后端下发 `spawn` / `geometry` / `triggerZones` 程序化生成地面、建筑、碰撞体与触发区标记（v1.0.0 为纯程序化，无外部模型与贴图），`disposeScene` 释放 geometry / material / texture。阶段六起允许低模 GLB 美术资产（见 `docs/阶段六-校园与美术升级已定决策.md`）。
- `roaming-controller.ts`：`RoamingController` 负责 WebGLRenderer、相机、Pointer Lock、键盘与鼠标监听、rAF 循环、resize / 失焦 / `visibilitychange`（切后台清空按键并重置帧计时）处理与 `dispose()` 清理；`dispose()` 先 `forceContextLoss()` 再 `dispose()` 释放 WebGL 上下文。触发与交互通过回调交给 store。
- `App.tsx`：`RoamingPanel` 经 `React.lazy` 按需加载（roaming 模式才拉取 Three.js；构建拆为 `RoamingPanel` 业务 chunk、`three` vendor chunk 与 `GLTFLoader` 异步 chunk，均仅漫游/预览时加载；当前主 chunk 272.38 kB / gzip 83.11 kB，`three` 574.69 kB / gzip 142.32 kB，`GLTFLoader` 46.39 kB / gzip 13.63 kB，`RoamingPanel` 67.72 kB / gzip 20.00 kB，CSS 38.49 kB / gzip 8.27 kB），加载中显示“正在加载 3D 场景…”。`vite.config.ts` 将 `chunkSizeWarningLimit` 设为 600，并通过 `manualChunks` 将 `node_modules/three/build` 拆为独立 `three` chunk（`GLTFLoader` 等附加模块保留为各自按需异步 chunk）。
- `api/guards.ts`：`isPlaythroughState` 深度校验布局（spawn/geometry/bounds/triggerZones 全量校验），布局结构非法转换为 `INVALID_RESPONSE` 错误而不是渲染崩溃；`checkLayoutSupport` 同时做防御式兜底。

操作：点击画面锁定视角，WASD 移动、鼠标转向，进入触发区后按 E 或点击交互；`Esc` 退出锁定后显示“点击画面锁定视角后开始漫游”遮罩。请求进行中（`loading` / `pendingChoice`）暂停移动与交互；进入对话/结局模式时组件卸载并释放全部资源。每次挂载在 effect 内新建 canvas 并在卸载时移除，避免复用已 `forceContextLoss` 的上下文。布局不支持或 WebGL 不可用时显示可读错误，不静默降级；锁定成功后自动清除先前的锁定失败提示。

相关单测：`src/__tests__/{collision,trigger,movement,layout,scene,roaming-controller,roaming-panel,guards}.test.ts` 与 `GameUI.test.tsx`（漫游接线与 StrictMode 卸载清理）。

实施计划与验收清单见 `plans/阶段一-工程底座与契约基线.md` 与 `plans/阶段二-3D可漫游.md`。

阶段六最终审查修复与真实桌面验收（2026-12-24，修复提交前端 `8303a2f`、后端 `26f2d74`）：`App` 手势解锁改为按 `audioManager.getContextState() === 'running'` 门控，`AudioManager.ensureContext` 遇 `closed` 重置 `unlocked` 后重建并重走解锁/环境音，`dispose()` 清空 `scene` 且 `App` 场景 effect 未认证时 `setScene(null)`；预览态点击/键盘 V 按钮均被忽略；`HudMenu` 移除禁用视角按钮的 `setCameraMode` 死代码与未用选择器，更新控制器注释；`visual-registry` 增加 `layoutVersion` 并按“显式版本 key → 同 id 且版本一致 → 默认程序化”解析，避免同 id 升版本误用旧道具清单；`scene.ts`/`glb-props.ts` 贴图释放改为遍历材质全部属性（覆盖 envMap/bumpMap/lightMap/clearcoatMap 等）；文档统一 GLB 实际体积 455,432 B（约 455 KB / 445 KiB）与“图书馆室内家具关闭投影”口径，性能预算统一 high=2 / medium=1.5 / low=1。测试新增/更新：App 音频上下文 closed 后手势重建、退出登录清场景、AudioManager 重建重启环境音/dispose 清场景、预览 V 按钮忽略、注册表版本不匹配回退、材质任意槽位与 GLB 贴图释放；前端 `verify` 20 files / 249 tests 通过、build 无告警（主 chunk 272.38 kB / gzip 83.11 kB，`three` 574.69 kB / gzip 142.32 kB，`GLTFLoader` 46.39 kB / gzip 13.63 kB，`RoamingPanel` 67.72 kB / gzip 20.00 kB，`PreviewRoamingStage` 0.68 kB / gzip 0.45 kB，CSS 38.49 kB / gzip 8.27 kB）。真实带界面 Chrome 159（Windows，CDP，视口 1426×806 DPR 1.5；临时账号 `qa_final` 与临时 Chrome 配置已清理）：登录→预览→新游戏→门口 E 进图书馆（-13.16,9.23）→出口 E 回校园（0,-1.92），`Page.bringToFront` 置前后取得原生 Pointer Lock；登录页首次手势创建/running 且 0 振荡器（无旧场景环境音），登录后预览启动环境音（3 振荡器/1 噪声源），退出登录 `closed=1/状态 closed`，登录页再次手势 `created=2/running` 且振荡器不增，再登录恢复会话/设置并启动环境音，外部 `close()` 后按键手势 `created=3/running` 且环境音重启（振荡器 6→9）；窗口最小化 `visibilityState=hidden` 时 `suspended=1/suspended`，恢复后 `resumed=1/running`；预览 V 按钮/键盘 V 无效，活跃态 V 键 third↔first 提示与持久化正确；中→低画质同 canvas、位置不变、缓冲宽度等于 CSS 宽（像素比 1）；静音/音量 0.35/低画质/视角刷新持久化；4 地点 GLB 正常加载（低画质持久态 draw call 37–46、三角面 4,902–7,041，帧间隔 6.06ms/p95 6.2ms），拦截 `tree_a.glb` 显示“部分视觉资产加载失败（campus_tree_a_v1），已回退对应程序化场景”；控制台无应用 error/warn。后端未改，复跑 `verify` 与 `test:integration`（3 suites / 43 tests）通过。

阶段六第 6 步低模 GLB 道具接入（2026-12-24）：新增 13 个 CC0 低模 GLB（`public/assets/models/`，约 455 KB（455,432 B / 445 KiB），Quaternius；清单/许可/来源与修改记录见 `public/assets/models/CREDITS.md`），在 `visual-registry.ts` 按 4 个布局 key 注册 `props` 道具清单并按语义锚点（building/trigger/portal/spawn 的包围盒中心或出生点 + 相对偏移/重复；不存玩法坐标）摆放：校园（3 种低模树 6 棵、街灯 4 盏）、图书馆（书柜 7 组、椅子 2 把、盆栽 2 盆、落地灯 1 盏）、旧教学楼（椅子 4 把、木箱 4 个、木桶 2 个、垃圾桶 1 个）、天台（水塔 1 座、木箱 4 个、木桶 1 个、金属围栏 6 片）；运行时按材质名重着色/自发光（街灯暖光玻璃、木质/金属适配夜间与室内氛围），图书馆室内家具关闭投影以控制 draw call。新增 `src/three/glb-props.ts`（`attachGlbProps`：按地点懒加载、同资产模板克隆共享几何/材质、按包围盒 `minY` 落地、按材质规则着色、失败计入可读提示、`dispose` 释放几何/材质/纹理并丢弃晚到加载结果）；`scene.ts` 增加 `visualReady` 与 `BuildSceneOptions`（可注入 `loadModel` 供测试、`onVisualStateChange` 报表），程序化场景先同步可用，GLB 至少一个成功后懒挂 `vn-glb-props` 组（不改动碰撞/触发/门户/布局几何，独立于 `vn-details`，切画质不重置）；`roaming-controller.ts` 增加 `onVisualNotice` / 测试注入 `loadGlb`，`RoamingPanel` 顶部胶囊显示降级提示（`data-testid="glb-fallback-notice"`）；`vite.config.ts` 的 `manualChunks` 收窄为只拆 `three/build` 核心，避免 `GLTFLoader` 并入后超 600 kB。真实 Chrome 159（Windows headless，Intel UHD Graphics）以临时账号 `qa_glb`（验收后已清理）实测 4 地点 1920×1080 高画质均加载成功、无应用 console error/warn：draw call 中位数 57–75、三角面 7,850–14,052（仍远低于 <150 call / <15 万三角面预算）；1920×1080 帧间隔均值 6.06–6.36ms（p95 ≤6.3ms），2560×1440 均值 6.82–9.54ms（p95 ≤12.3ms）；拦截 `tree_a.glb` 时显示“部分视觉资产加载失败（campus_tree_a_v1），已回退对应程序化场景”。`npm run verify` 20 files / 249 tests 通过、build 无告警（主 chunk 272.38 kB / gzip 83.11 kB，`three` 574.69 kB / gzip 142.32 kB，`GLTFLoader` 46.39 kB / gzip 13.63 kB，`RoamingPanel` 67.72 kB / gzip 20.00 kB，`PreviewRoamingStage` 0.68 kB / gzip 0.45 kB，CSS 38.49 kB / gzip 8.27 kB）。当前为“局部低模 GLB 道具 + 程序化场景”；**仍未实施：整场景 GLB 替换/精细 PBR 升级、第三人称角色/动画与真实视角切换、跳跃、地图点击寻路/传送。**

阶段六性能基线、视觉走查与 three 分包（2026-12-24）：使用 Windows 真实 Chrome 159（`headless=new`，CDP；Intel UHD Graphics / ANGLE D3D11，24 核逻辑处理器；临时 QA 账号 `qa_perf`、临时 CORS 与临时 Chrome 配置已清理，`.env` 已恢复）以 WebGL 绘制统计（拦截 `drawElements/drawArrays/drawRangeElements/*Instanced`，含高画质阴影 pass）+ rAF 采样（每场景 warmup 20 + 150 帧）+ `Performance.getMetrics` 完成 4 地点性能基线：
- 1920×1080 DPR 1 三档：draw call 中位数 15–30（高 26–30 / 中 20–25 / 低 15–17），三角面 146–2414（图书馆高 2414、校园高 1314、旧教学楼高 494、天台高 326；低档 146–170）；全部远低于预算（draw call < 150、三角面 < 15 万）。高画质帧间隔平均 6.18–7.55ms（p95 6.2–12.2ms，headless 虚拟调度折算约 132–162fps），中/低 6.06–6.34ms；主线程 TaskDuration 0.56–0.80ms/帧、ScriptDuration 0.31–0.56ms/帧；仅校园中画质出现 1 帧 30.2ms 毛刺（疑 GC），其余无 >18ms 帧。
- 2560×1440 DPR 1 高画质：draw call / 三角面不变，帧间隔平均 7.72–10.10ms（p95 12.2ms，约 99–130fps），CPU 0.64–0.77ms/帧，无 >18ms 帧。
- DPR 2（1920×1080 CSS，校园）像素比上限实测：高画质缓冲 3840×2160（cap 2）平均 17.7ms、p95 18.3ms、125/150 帧 >18ms（约 56.5fps，Intel UHD 集显不达 60）；中画质 2880×1620（cap 1.5）9.25ms（约 108fps）；低画质 1920×1080（cap 1）6.06ms（约 165fps）。校准结论：现有 high/medium/low 档位与像素比上限保持不改码；集显 DPR≥2 如遇卡顿建议选“中/低”，独显可用“高”；GLB 资产接入后需按同口径复测。
- 全视口视觉走查（同一 Chrome，1440×900 与 1920×1080 共 16 张截图，覆盖登录页、校园/图书馆漫游 HUD、菜单、图鉴展开、校园地图、图书馆地图（含校园总览与“当前位置：图书馆”高亮）、对话页、普通结局页）：各页面全视口无横向滚动条（登录页 1440 下两栏 `828px + 612px`、表单 `392×448`，1920 下内部 `1720px` 居中网格且 `main` 全屏）；漫游 canvas 像素尺寸等于视口（DPR 1），HUD 按钮均在视口内；菜单抽屉宽 460px 且完整在视口内，图鉴展开纵向滚动（`scrollHeight 1165`，在容器内滚动）；地图纸面 1440×900 下 `1408×777`、1920×1080 下 `1440×793`，不超出视口；对话/结局 `section` 与 `.vn-page-pad` 铺满视口、无溢出与重叠。应用控制台无 error/warn（仅 favicon.ico 404 一次，非应用错误）。headless Chrome 拒绝真实 `requestPointerLock()`（显示“鼠标锁定失败，请再次点击画面”），本轮未复测真实锁定手感；锁定/退出逻辑仍由单测与 2026-12-21 真实桌面浏览器人工确认覆盖。
- 漫游分包：`vite.config.ts` 的 `build.rollupOptions.output.manualChunks` 将 `node_modules/three/build` 拆为独立按需 vendor chunk（仅漫游/预览懒加载时加载，首屏不加载），漫游业务 chunk 不再逼近 600 kB 阈值。`npm run verify` 通过（lint / typecheck / api:check / 20 files / 238 tests / build 均通过）；build 无告警：主 chunk 272.32 kB / gzip 83.09 kB，`three` 542.20 kB / gzip 134.03 kB，`RoamingPanel` 55.87 kB / gzip 16.94 kB，`PreviewRoamingStage` 0.68 kB / gzip 0.46 kB，CSS 38.28 kB / gzip 8.24 kB。（注：接入 `GLTFLoader` 与最终审查修复后最新分包与 249 测试数字见上一节。）

阶段六（3D 校园 + 地图 + GLB 美术渐进升级 + UI 改版）已定决策见 `docs/阶段六-校园与美术升级已定决策.md`，实施方案见 `plans/阶段六-校园地图与美术升级方案.md`。第 0 步静态稿已确认通过（`docs/阶段六-静态稿/index.html` 保留为设计归档，说明见 `docs/阶段六-静态稿说明.md`）；第 1 步基础层已落地（2026-12-23）：设计 token 落到 `src/styles.css`（完整 `--vn-*` 变量）、`three/portal.ts` 纯函数、`isSceneLayout`/`isPortal` 守卫、`fetchLocationLayout`、`preview` 只读预览子态（无 active 存档或 ended 时加载校园布局，写操作被守卫拦截，开始新游戏后自动退出预览）、控制器门户检测与 E 分发（门户优先于触发区）、漫游面板门户提示；前端 `verify` 15 files / 144 tests、build 无告警（`PreviewRoamingStage` 独立懒加载 chunk）。第 4 步地图、移动与交互补全（2026-12-24）：M 键全屏地图（`MapOverlay.tsx`，当前室内/校园平面 + 室内时懒加载校园总览，含建筑名称、门户与触发区标记、玩家位置朝向、“已到访/触发区 x/y”状态；只做标记与指路，不做点击传送/寻路；M 开/关、Esc 关闭）；Shift 奔跑（`resolveMoveSpeed` 1.8x，经 `moveWithCollision` 子步碰撞不穿墙）；门户可视化与交互高亮（`scene.ts` 新增门户半透明盒+描边标记与 `setHighlight`，控制器按门户优先于触发区同步高亮）；建筑可读名称映射（`minimap.ts` `buildingLabel`）；HUD 操作提示恢复 `Shift 奔跑 · M 地图`。前端 `verify` 17 files / 166 tests、build 无告警（主 chunk 259.60 kB / gzip 79.27 kB，漫游 chunk 570.29 kB / gzip 142.77 kB）；内置浏览器复核 M 地图打开/关闭与无控制台噪声（临时复核账号已清理、`.env` 已恢复）。

阶段六音频/画质/V 键审查修复（2026-12-24）：`App` 音频解锁监听改为常驻（`!audioManager.isUnlocked()` 时调用 `unlock()`，logout close/再次登录可重新解锁）；`AudioManager.unlock()` 仅在 `resume()` 成功且 `context.state==='running'` 时 `markUnlocked()`（被拒保持 false 可重试），`playCue` 在上下文非 running 时早退；`suspend/resume` 使用 `desiredRunning` + 串行链；场景切换 `stopAmbience(false)` 对 `ambienceGain` 0.2s 淡出并在 now+0.25 停止、280ms 后断开；`ensureContext` 遇 `closed` 重建；`setMuted/setVolume` 与最新已存设置合并（不覆盖 quality/cameraMode）且值未变跳过；`useAppStore.resetSettings` 写 `DEFAULT_SETTINGS`；`HudMenu` 取消静音先 `audioManager.setMuted(next)` 再 `playCue('ui_click')`。`RoamingController` 新增 `setQuality`（仅更新像素比/阴影/`BuiltScene.setQuality` 雾与细节层，保留玩家/输入/相机），`RoamingPanel` 画质独立 effect 同步、挂载 effect 不再依赖 quality；`scene.ts` `BuiltScene.setQuality` 原地更新雾/阴影/细节，高画质真实启用 `sun.castShadow` + 1024 shadow map + 建筑投影/地面接收，像素比上限 high=2 / medium=1.5 / low=1，控制器移除 `MAX_PIXEL_RATIO` 并在 `handleResize` 按 `resolvePixelRatio` 更新；V 键只经 `onCameraModeToggle` 触发 store 切换（暂停/预览态/长按忽略），`RoamingPanel` 仅进入 third 弹提示且单一定时器可清理，切回 first 清提示不弹；`updateAudioCues` 在暂停或预览态门控；`disposeScene` 增加 `InstancedMesh.dispose()`。测试新增/更新（音频重试/关闭再解锁/淡出/串行、画质不重建/不重置位置、InstancedMesh.dispose、V 键单一状态源、高画质阴影与 setQuality）。前端 `verify` 20 files / 238 tests 通过、build 无告警（主 chunk 272.27 kB / gzip 83.08 kB，漫游 chunk 598.26 kB / gzip 151.08 kB，CSS 38.28 kB / gzip 8.24 kB）；后端 `verify` 22 suites / 261 tests、`test:integration` 3 suites / 43 tests 通过，OpenAPI 一致。真实浏览器实测：登录首交互启动音频（running）、预览态 V 键无效、漫游中 V 键 third↔first 提示正确、中→低画质切换 canvas 不替换且位置保持 `60.0,27.4`（像素尺寸 1153×1278→769×852）、静音/画质持久化并刷新保持、退出登录 `closed=1` 再次登录新建上下文 running、控制台无 error/warn；`document.hidden` 不可覆盖，隐藏 suspend/恢复 resume 与自动播放被拒重试由自动化测试覆盖。（最终真机已通过窗口最小化验证 suspend/resume，见上文章节。）

阶段六第 6 步前置：程序化细节与氛围（2026-12-24）：新增 `frontend/src/three/scene-details.ts`（`buildProceduralDetails(layout, detailLevel)`，单一 `vn-details` 分组）；`QualityBudget`/`QualityProfile` 新增 `detailLevel`（高 2 / 中 1 / 低 0，低档为空分组），按布局 bounds/id/spawn 自动生成低模细节并用 `InstancedMesh` 合批：校园建筑暖/暗/熄灯窗格、公告栏与黑板纸片、旧教学楼储物柜门缝与粉笔槽、图书馆彩色书脊、室内暖色顶灯条 + 暖色 `PointLight`（图书馆/旧教学楼）、校园低模树（树干+树冠两次实例绘制）、出生点到各门户的地面引导条、非校园地砖 `GridHelper`、建筑/家具细顶盖；`scene.ts` 按地点切换背景/雾（`loc_campus` 42–135、`loc_library` 24–78、`loc_old_building` 22–74、`loc_rooftop` 48–145，低画质无雾）与半球光/主平行光色调，并按对象语义给建筑/家具上色（木色、金属灰、黑板深色代替原彩色循环），不改布局/碰撞/触发/门户/剧情数据。新增 `scene.test.ts` 6 项与 `settings-visual.test.ts` 画质预算断言更新；前端 `verify` 20 files / 222 tests 通过、build 无告警（主 chunk 270.69 kB / gzip 82.70 kB，漫游 chunk 596.77 kB / gzip 150.69 kB · 仍在 600 kB 阈值内，CSS 38.28 kB / gzip 8.24 kB）。真实浏览器实测：校园预览/旧教学楼/图书馆/天台均可见对应程序化细节与地点氛围，180 帧 rAF 平均 12.11ms（约 82.6fps，p95 12.2ms），控制台无 error/warn（临时 QA 账号与数据已清理、`.env` 已恢复）。状态：第 1~5 步与第 6 步前置已完成，**第 6 步低模 GLB 资产替换仍待实施**（当前无外部模型/音频文件）。

全局 UI 布局全视口修复（2026-12-24）：按统一规范把主页面默认布局改为以浏览器视口为基础——`App` 非 3D 分支移除 `max-w-[1120px]` 居中壳与多余留白，改为 `min-h-screen w-screen` 全视口 `<main>`，`ErrorBanner` 悬浮置顶；`styles.css` 新增 `.vn-page`（`width:100%; min-height:100vh/100dvh`）与 `.vn-page-pad`（`clamp(20px,4.5vw,72px)`）公共布局类。剧情互动页（`DialoguePanel`）去掉 `mt-6` 卡片壳与 `max-w-[880px]/[660px]/[720px]` 限制，改为全视口场景底 + 顶部地点/节点元信息栏 + 宽幅剧情区（`lg` 宽屏两栏：左侧正文/碎片提示，右侧互动选项，窄屏堆叠；字号/选项内边距随视口 `clamp` 重排）；“已完成”提示页同样全视口宽幅。结局页（`EndingPanel`）去掉卡片壳与 `max-w-[720px]`，全视口底 + 宽屏左标题/右正文两栏 + 操作按钮。地点探索/碎片收集页（`LobbyPanel` + `ProgressGallery`）改为全视口米纸页；`FragmentGallery`/`LocationProgress` 新增 `variant: 'page' | 'panel'`，图鉴页 `page` 变体为 `sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5` 碎片卡网格与 `sm:grid-cols-2 lg:grid-cols-4` 地点网格，右上菜单抽屉保持紧凑 `panel`；`MapOverlay` 纸面最大宽度放宽到 `min(1440px,100%)`，`HudMenu` 抽屉由 340px 放宽到 `min(460px,calc(100%-5rem))`。新增/更新布局回归测试（App 主界面 `min-h-screen w-screen` 无 `max-w`、对话/已完成提示/结局/大厅均 `vn-page` 且无旧窄容器、图鉴页多列网格）。前端 `verify` 20 files / 216 tests 通过、build 无告警（主 chunk 270.65 kB / gzip 82.69 kB，漫游 chunk 578.93 kB / gzip 144.99 kB，CSS 38.18 kB / gzip 8.22 kB）。真实浏览器实测（1400+ 宽视口）：旧教学楼回忆片段页对话区 1440×900 全视口，宽屏两栏 `714+461px`；真结局页 1440×900 全屏两栏 `337+926px`；大厅/图鉴页 1440×900 全屏、碎片网格 4 列 `325.67px × 4`、地点探索 4 列；登录页与 3D 校园/预览页保持全视口；控制台无 error/warn（验收用临时 QA 账号与 playthrough 已清理、`.env` 已恢复）。

阶段六第 5 步：程序化音频管理器与基础设施（2026-12-24，前端 `21e6601` 之后）：新增 `src/audio/audio-manager.ts`（Web Audio 振荡器/噪声/滤波器/包络合成 `ui_click`/`interact_prompt`/`door`/`footstep`/`dialogue_advance`/`fragment` 与各场景环境底噪 + 慢速和弦 BGM 占位；`BgmSource` 接口预留后续换文件；首次用户交互/锁定视角/开始新游戏后才创建并 `resume` AudioContext，退出登录/卸载 `close`，页面隐藏 `suspend`/恢复可见 `resume`；静音/音量持久化到 `localStorage` 的 `vn_stage6_settings`）；`App` 绑定首次交互解锁、按模式/地点切换场景（`campus`/`library`/`old_building`/`rooftop`/`dialogue`/`ending`）、静音/音量同步与卸载关闭；控制器在进入交互目标/移动/门户交互时回调音频提示；store 在选项推进/获得碎片/进入地点/登录成功后触发音效。新增 V 键视角占位：`CameraMode = 'first' | 'third'` 存于设置（`useAppStore.settings.cameraMode`），`RoamingController.getCameraMode()/setCameraMode()` 与 `KeyV` 只给出“第三人称视角开发中 · 当前为第一人称”只读提示并保持第一人称渲染，HUD 左下“V 视角（预留/开发中）”可点击提示，菜单“视角切换”按钮禁用并标“第三人称开发中”。新增视觉注册表与画质档位：`src/three/visual-registry.ts` 按 `locationId`/布局 key 映射 4 个地点（当前全部 `assetKey=null` 回退程序化 box，预留 GLB 资源 key/url/scale/offset/yawOffset/license/source；`buildScene` 支持注入注册表条目，GLB 缺失时给出可读回退提示且不白屏；`dispose` 释放 geometry/material/texture 与 WebGL context）；`QualityTier = 'high' | 'medium' | 'low'` 默认 `medium`，控制 `maxPixelRatio`（2/2/1）、阴影预留开关与雾开关，菜单提供静音/音量/画质切换并持久化。测试新增 `audio-manager.test.ts`、`settings-visual.test.ts`、`app-audio.test.tsx` 及控制器/面板的 V 键、画质、音频提示用例；前端 `verify` 20 files / 212 tests 通过、build 无告警（主 chunk 268.65 kB / gzip 82.17 kB，漫游 chunk 578.89 kB / gzip 144.96 kB，CSS 35.54 kB / gzip 7.73 kB）。状态：第 1~4 步已完成，**第 5 步音频已落地（程序化合成 + BGM 占位）；第 6 步低模 GLB 资产未实施**（当前无外部 GLB、无外部音频文件；`V` 视角第三人称、跳跃、地图点击寻路/传送仍待后续）。

阶段六新交互缺陷修复（2026-12-24）：锁定视角按 M 打开全屏地图时先 `exitPointerLock()`（`RoamingController.releasePointerLock()`），地图打开期间 `isPaused` 为真导致移动/按 E/点击重新锁定全部暂停，M/Esc/关闭按钮/点击遮罩均可关闭；`onPlayerUpdate` 改为时间门控为主（约 10Hz 上限，冲刺持续移动不刷爆 HUD）；预览态（`isInteractable() === false`）始终 `setHighlight(null)` 且不回调 `onActiveZoneChange/onActivePortalChange`；室内全屏地图的校园总览按当前地点显示 `当前位置：${locationName}` 并高亮对应校园入口门户；Shift 冲刺改为 `ShiftLeft/ShiftRight` 分别记录、锁定时清空输入、忽略输入框/可编辑元素的键盘事件；`styles.css` 新增 `--vn-color-zone`/`--vn-color-zone-strong`/`--vn-color-accent-paper`/`--vn-color-paper-line-strong`，`scene.ts`/`Minimap.tsx`/`MapOverlay.tsx` 统一使用 token；测试夹具新增 `loc_campus` 布局（`campusLayout()`）并补锁定态 M/Esc、预览态高亮、节流、Shift 焦点等回归测试。前端 `verify` 17 files / 178 tests、build 无告警；后端 `verify` 22 suites / 261 tests、`test:integration` 3 suites / 43 tests 通过。

全屏沉浸式舞台布局（2026-12-24）：漫游与只读预览改为整个视口铺满（`main` 为 `h-screen w-screen overflow-hidden`，`RoamingStage`/`RoamingPanel`/`PreviewRoamingStage` 为 `fixed inset-0 h-screen w-screen overflow-hidden`），去掉原 `max-w-[1120px]` 居中容器、卡片边框圆角、标题块与 `h-[420px]` 固定高度；canvas 容器 `h-full w-full`，控制器沿用 window `resize` + ResizeObserver 同步 `setSize` 与相机宽高比；HUD 全部悬浮：左上小地图 + `地点名 · locationId` + 已探索进度，右上圆形菜单，右侧中部“地图 / 图鉴”快捷按钮（`HudMenu` 新增 `defaultGalleryOpen`），左下操作提示胶囊、右下图鉴计数、底部中央提示胶囊与未锁定提示胶囊；`ErrorBanner` 在舞台模式下悬浮置顶。实际效果：canvas 与视口等大（无滚动条），窗口缩放后 canvas 宽高与 DPR 同步更新。前端 `verify` 17 files / 169 tests、build 无告警（主 chunk 259.92 kB / gzip 79.35 kB，漫游 chunk 571.76 kB / gzip 143.01 kB）。

登录页全屏布局调整（2026-12-24）：未认证时 `App` 直接渲染 `AuthPanel`（`main[aria-label=登录页]`，`min-h-screen w-full`，直接铺满 100vw × 100vh），去掉外层 `max-w-5xl rounded-2xl border shadow` 蓝黑大容器与外围留白；两栏保持左宣传区（响应式 `clamp` 内边距/字号）右米纸登录卡片，会话恢复/当前模式/后端连接检查移到卡片下方深色可读样式，`ErrorBanner` 移到卡片上方；`styles.css` 的 `body` 改用 `--vn-color-ink-950` 与 `--vn-font-sans`、`html/body/#root` 设 `min-height`。前端 `verify` 16 files / 157 tests、build 无告警（主 chunk 260.80 kB / gzip 79.50 kB，CSS 33.20 kB）。

第 3 步 UI 风格替换已落地（2026-12-23）：按已确认静态稿改版——登录页为档案册封面双栏 + 米纸表单（`AuthPanel`，保留可访问名称与错误码展示位）；图鉴/大厅回退面板为旧纸张卷宗（`LobbyPanel`，头部统计 已收集/到访/触发区，按钮改档案册样式）；对话改为淡入轻对话框（`DialoguePanel`：半透明渐变底 + 2px 铜橙左细线 + 细线序号选项 + 碎片提示，保留选项/禁用/错误逻辑）；结局页沿用同一轻对话框语言（`EndingPanel`）；`styles.css` 新增 `.vn-paper`/`.vn-cut-tr`/`.vn-eyebrow`/`.vn-btn-archive*`/`.vn-scene`/`.vn-dialogue-in` 共用类；`App` 外壳宽度统一为 `max-w-5xl`。前端 `verify` 16 files / 156 tests、build 无告警（主 chunk 259.60 kB / gzip 79.26 kB，CSS 32.52 kB）。

第 1/2 步审查修复（2026-12-23）：`loadPreview(signal?)` await 后二次校验会话/active 存档/abort，`SESSION_LOADED`/`CURRENT_LOADED`/`PREVIEW_LOADED` 在 active 时统一清 `preview`（删除冗余 `isPreviewActive`），修复延迟预览响应锁死写操作；预览态不再传 `busy`（可移动），锁定后不显示 `E` 提示；`ProgressGallery` 改用米纸 token、地点卡只显示触发区 `x/y` 与细进度条（不列 prompt）；`RoamingPanel` 对 `onPlayerUpdate` 节流（≥100ms 或位置/朝向变化才重渲染）、`showHud` 不再触发 WebGL 重建、操作提示移除未实现的 Shift/M 文案；测试 mock 掉 `roaming-controller`/`fetchLocations`/`fetchProgress`，消除 WebGL 与跨用例污染；前端 `verify` 16 files / 156 tests、build 无告警（主 chunk 249.11 kB / gzip 77.12 kB，漫游 chunk 562.17 kB / gzip 140.37 kB）。

第 2 步漫游 HUD 与右上菜单已落地（2026-12-23）：左上圆形小地图（`Minimap.tsx` + `three/minimap.ts`，由后端布局投影）、地点名/探索进度、底部情境提示胶囊（门户优先）、左下操作提示、右下小号图鉴入口；`HudMenu.tsx` 档案目录抽屉（新游戏/继续/图鉴折叠/退出登录/兜底“快捷切换（备用）”折叠）；控制器 `onPlayerUpdate` 与 `isInteractable`（预览态可移动但禁用交互）；`LobbyPanel` 仅作预览加载失败回退。前端 `verify` 16 files / 152 tests、build 无告警（漫游 chunk 562.02 kB / gzip 140.28 kB）。后续按顺序：UI 风格替换 → M 地图/Shift 跑/交互高亮 → 音频管理器 → 程序化细节/Canvas 纹理（GLB 可选增量）。

## 阶段五联调狗粮（2026-12-21）

- 阶段四旧存档迁移方案关闭为“严格拒绝、不静默迁移”（详见 `backend/plans/阶段一-工程底座与契约基线.md`），前端无需改动。
- 自动化补测：`use-game-store.test.ts` 新增 409 触发冲突重拉当前快照、422 非法选项保留原快照并记录错误码两条用例；`npm run verify` 通过（14 files / 129 tests，build 无告警）。
- 真实浏览器走查（`http://localhost:5173`，IDE 内置浏览器，Pointer Lock 用 CDP 模拟锁定；桌面真实 Pointer Lock 手感随后于 2026-12-21 由使用者确认通过，见 `plans/阶段三-剧情闭环.md` 第 11 节）：登录恢复 → 新游戏 → 图书馆触发对话/刷新恢复/普通结局 → 大厅图鉴一致 → 旧教学楼（黑板、储物柜，含侧分支回主链）→ 天台（水箱、围栏，含侧分支回主链，绕通风口）→ 切回图书馆集齐 5 碎片达真结局（version 32）→ 返回大厅图鉴 5/5、三地点触发区全 ✓ → 注入图鉴接口 409 显示错误码与 requestId 并重试恢复；控制台无 error/warn。记录见 `plans/阶段三-剧情闭环.md` 第 10 节。

## 发布验收口径（2026-12-21）

- 统一发布验收清单见 `plans/发布验收清单.md`（与 `backend/plans/发布验收清单.md` 同一状态口径）：阶段一/二/三/四完成，阶段五自动化、内置浏览器狗粮与真实桌面浏览器人工确认均已完成（2026-12-21 使用者确认“目前没问题”，记录见 `plans/阶段三-剧情闭环.md` 第 11 节）。
- 最终数字：`npm run verify` 14 files / 129 tests 通过，build 无告警（主 chunk 244.78 kB / gzip 76.13 kB，漫游 chunk 548.42 kB / gzip 136.87 kB）；`npm audit --audit-level=moderate` 0 漏洞（CI 新增独立 `audit` job）；`frontend/openapi.json` 与后端一致。
- 真实桌面浏览器确认完成后，请把结果与日期写回 `plans/阶段三-剧情闭环.md` 第 11 节（区分“CDP 模拟”与“真实桌面手感”）。
