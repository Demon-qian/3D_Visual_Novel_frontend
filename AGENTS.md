# Frontend Agent Notes

- 项目总规划见根目录 `3D 视觉小说项目规划简要说明.md`，以该文档为准。
- 目录职责：`src/three/` 3D 渲染层、`src/vn/` 视觉小说层、`src/store/` 状态层、`src/api/` 接口层、`src/components/` 大厅与通用 UI、`src/__tests__/` 单元测试。
- 前端不负责剧情合法性判定，不直接操作数据库；剧情节点与选项全部由后端下发。
- 使用原生 Three.js，不引入 R3F、物理引擎或通用引擎层。
- 美术资产口径（2026-12-22 用户确认的新决策，取代早期“不引入外部模型文件”的限制）：阶段一至阶段五（v1.0.0）已按程序化 box 跑通；**阶段六起允许引入低模 GLB**（Kenney/Quaternius/Tripo 等），但玩法数据仍以 `scene-layouts.json` 下发的 `spawn`/`geometry`/`triggerZones`/`portals` 为唯一事实来源；资产按稳定 key 映射、加载失败回退程序化 box、记录来源与许可，不把碰撞或交互绑定到模型节点名。详见 `docs/阶段六-校园与美术升级已定决策.md`。
- 文档与阶段计划分别维护在 `docs/`、`plans/`。
- 未经确认不得更改技术栈与接口契约。
