# 阶段六低模 GLB 资产清单与许可

本目录下的 13 个 GLB 均为 **CC0 1.0 Universal** 低模资产，作者 **Quaternius**（<https://quaternius.com>）。
文件取自 Hugging Face 数据集 `codepawl/quaternius-glb` 的 `engine/` 无压缩版本（由原始 Quaternius CC0 包转换为 GLB）：

- 数据集：<https://huggingface.co/datasets/codepawl/quaternius-glb>
- 许可：CC0 1.0（<https://creativecommons.org/publicdomain/zero/1.0/>），无需署名；此处保留来源记录
- 使用方式：仅作为场景视觉道具（不参与碰撞、触发、门户、剧情或存档）；运行时按 `frontend/src/three/visual-registry.ts` 的语义锚点摆放、缩放/朝向，并对材质底色/自发光做少量场景化重着色（CC0 允许修改），未改动几何与拓扑。

| 本目录文件 | 原始包 / 模型 | 三角面 | 字节 | 来源页 |
|---|---|---|---:|---|
| `tree_a.glb` | Simple Nature Pack / Tree1 | 390 | 25,732 | <https://quaternius.com/packs/simplenature.html> |
| `tree_b.glb` | Simple Nature Pack / Tree2 | 526 | 32,208 | <https://quaternius.com/packs/simplenature.html> |
| `tree_c.glb` | Simple Nature Pack / Tree3 | 394 | 22,876 | <https://quaternius.com/packs/simplenature.html> |
| `streetlight.glb` | Modular Streets Pack / Streetlight Single | 1,028 | 54,592 | <https://quaternius.com/packs/modularstreets.html> |
| `bookcase.glb` | Furniture Pack / BookCaseBooks | 1,456 | 74,924 | <https://quaternius.com/packs/furniture.html> |
| `chair.glb` | Furniture Pack / Chair | 216 | 10,076 | <https://quaternius.com/packs/furniture.html> |
| `plant.glb` | Furniture Pack / Plant | 264 | 15,356 | <https://quaternius.com/packs/furniture.html> |
| `floor_lamp.glb` | Furniture Pack / Lamp | 108 | 6,300 | <https://quaternius.com/packs/furniture.html> |
| `crate.glb` | Modular Platformer Pack / Crate | 732 | 35,100 | <https://quaternius.com/packs/modularplatformer.html> |
| `barrel.glb` | Medieval Dungeon Pack / Barrel | 476 | 26,536 | <https://quaternius.com/packs/medievaldungeon.html> |
| `trashcan.glb` | Survival Pack / Trashcan | 739 | 38,208 | <https://quaternius.com/packs/survival.html> |
| `water_tower.glb` | Farm Buildings Pack / WaterTower | 2,507 | 103,880 | <https://quaternius.com/packs/farmbuildings.html> |
| `metal_fence.glb` | Cyberpunk Game Kit / Fence | 160 | 9,644 | <https://quaternius.com/packs/cyberpunkgamekit.html> |

合计 455,432 字节（约 455 KB / 445 KiB，未压缩），按地点懒加载（只加载当前布局引用的模型），加载失败自动回退程序化 box 场景并给出可读提示；切换地点/卸载时释放几何体、材质与纹理。
