// 本文件由 scripts/generate-api.mjs 根据 openapi.json 自动生成，请勿手改。

export interface paths {
    "/api/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 存活探针（liveness） */
        get: operations["HealthController_getHealth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/health/ready": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 就绪探针（readiness）：检查数据库连接与 SELECT 1 */
        get: operations["HealthController_getReady"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 登录
         * @description 校验 bcrypt 密码后签发 HttpOnly 会话 Cookie 与双提交 CSRF Cookie。
         */
        post: operations["AuthController_login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 当前会话 */
        get: operations["AuthController_getSession"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 登出
         * @description 校验 CSRF 后清除会话与 CSRF Cookie。
         */
        post: operations["AuthController_logout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/locations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 获取地点列表
         * @description 按 sortOrder 升序返回全部地点，供大厅/漫游层做地点切换。
         */
        get: operations["LocationController_list"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/locations/{locationId}/layout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 只读获取地点当前布局
         * @description 阶段六新增：未开局预览校园使用。只读当前布局 DTO，不创建 playthrough、不写 checkpoint、不改变进度。
         */
        get: operations["LocationController_getLayout"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/playthroughs/new": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 开始新游戏
         * @description 在 sortOrder 最小地点创建 active playthrough（version=1）并写入初始 checkpoint。
         */
        post: operations["PlaythroughController_createNew"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/playthroughs/current": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 获取当前进度 / 继续游戏
         * @description 从 playthrough、playthrough_fragment、playthrough_choice_log 事实源组装；读取最新 checkpoint 做版本与一致性校验。
         */
        get: operations["PlaythroughController_getCurrent"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/playthroughs/current/progress": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 获取当前玩家的进度与碎片图鉴
         * @description 基于当前存档（active 优先，否则最近 ended）的事实源返回全量碎片收集状态、各地点当前布局触发区完成状态与到访状态；无存档时返回未收集/未到访骨架。
         */
        get: operations["PlaythroughController_getProgress"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/playthroughs/enter-location": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 进入地点（漫游态）
         * @description 需要 active 且 current_node_id 为空；成功后写入新 checkpoint，重复进入同一地点按幂等无操作返回。
         */
        post: operations["PlaythroughController_enterLocation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/playthroughs/current/choices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 提交当前节点选项
         * @description 单事务推进节点、碎片发放、版本 +1、写 choice_log（幂等键/request_hash/response_schema_version）与自动存档。
         */
        post: operations["PlaythroughController_submitChoice"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/triggers/{triggerId}/interact": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 触发区域交互
         * @description 未消耗触发区从漫游态进入入口节点并自动存档；已消耗区域只读返回固定完成节点，不改状态与版本。
         */
        post: operations["TriggerController_interact"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        HealthResponseDto: {
            /**
             * @description 服务健康状态
             * @example ok
             */
            status: string;
            /**
             * @description 服务标识
             * @example 3d-visual-novel-backend
             */
            service: string;
        };
        ErrorResponseDto: {
            /**
             * @description 稳定的错误码
             * @example VALIDATION_FAILED
             */
            code: string;
            /**
             * @description 可读错误信息
             * @example 请求参数不合法
             */
            message: string;
            /**
             * @description 请求追踪 ID
             * @example 0f6c8f6e-3c5e-4b0e-9d9a-0b6f3f6f6f6f
             */
            requestId: string;
        };
        LoginDto: {
            /**
             * @description 用户名
             * @example demo_player
             */
            username: string;
            /**
             * Format: password
             * @description 密码
             * @example your-password
             */
            password: string;
        };
        SessionUserDto: {
            /** @example 1 */
            id: string;
            /** @example demo_player */
            username: string;
            /** @example 演示玩家 */
            displayName: string | null;
        };
        SessionResponseDto: {
            /** @example true */
            authenticated: boolean;
            user: components["schemas"]["SessionUserDto"] | null;
            /**
             * @description 后端实际使用的 CSRF Cookie 名，前端据此读取 Cookie
             * @example vn_csrf
             */
            csrfCookieName: string;
        };
        LocationDto: {
            /** @example loc_library */
            id: string;
            /** @example 图书馆 */
            name: string;
            /** @example 校园里的旧图书馆 */
            description: string | null;
        };
        LayoutSpawnDto: {
            /** @example 0 */
            x: number;
            /** @example 0 */
            y: number;
            /** @example 0 */
            z: number;
            /** @example 0 */
            yaw: number;
        };
        BoundsDto: {
            /** @example -1 */
            minX: number;
            /** @example 0 */
            minY: number;
            /** @example -1 */
            minZ: number;
            /** @example 1 */
            maxX: number;
            /** @example 2 */
            maxY: number;
            /** @example 1 */
            maxZ: number;
        };
        GeometryBoxDto: {
            /** @example building_main */
            id: string;
            /** @example box */
            type: string;
            bounds: components["schemas"]["BoundsDto"];
        };
        LayoutGeometryDto: {
            buildings: components["schemas"]["GeometryBoxDto"][];
            colliders: components["schemas"]["GeometryBoxDto"][];
        };
        TriggerZoneDto: {
            /** @example zone_library_notice */
            id: string;
            bounds: components["schemas"]["BoundsDto"];
            /** @example 查看公告栏 */
            prompt: string;
            /** @example node_library_01 */
            entryNodeId: string;
            /** @example node_library_done */
            completedNodeId: string;
        };
        PortalDto: {
            /** @example portal_campus_library */
            id: string;
            bounds: components["schemas"]["BoundsDto"];
            /** @example 进入图书馆 */
            prompt: string;
            /** @example loc_library */
            targetLocationId: string;
        };
        SceneLayoutDto: {
            /** @example layout_library_v1 */
            id: string;
            /** @example loc_library */
            locationId: string;
            /** @example 1 */
            layoutVersion: number;
            /** @example 1 */
            schemaVersion: number;
            /** @example 1 */
            compatibleFromVersion: number;
            spawn: components["schemas"]["LayoutSpawnDto"];
            geometry: components["schemas"]["LayoutGeometryDto"];
            triggerZones: components["schemas"]["TriggerZoneDto"][];
            /** @description 阶段六新增：校园建筑门口/室内出口的门户（旧布局为空数组） */
            portals: components["schemas"]["PortalDto"][];
        };
        NodeViewDto: {
            /** @example node_library_01 */
            id: string;
            /**
             * @example story
             * @enum {string}
             */
            nodeType: "story" | "ending" | "completed";
            /** @example null */
            endingType: string | null;
            /** @example null */
            speaker: string | null;
            /** @example 公告栏上贴着一张褪色的社团招新海报…… */
            text: string;
        };
        ChoiceViewDto: {
            /** @example choice_library_01_take */
            id: string;
            /** @example 取下纸条 */
            text: string;
            /** @example 0 */
            sortOrder: number;
        };
        FragmentViewDto: {
            /** @example frag_library_notice */
            id: string;
            /** @example 公告栏里的旧纸条 */
            name: string;
            description: string | null;
            /** @example 1 */
            sortOrder: number;
        };
        PlaythroughStateDto: {
            /**
             * @description playthrough 主键（字符串形式）
             * @example 1
             */
            playthroughId: string;
            /**
             * @example active
             * @enum {string}
             */
            status: "active" | "ended";
            /** @example 1 */
            version: number;
            location: components["schemas"]["LocationDto"];
            layout: components["schemas"]["SceneLayoutDto"];
            /** @example null */
            currentNodeId: string | null;
            /** @example null */
            endingNodeId: string | null;
            /**
             * @example null
             * @enum {string|null}
             */
            endingType: "normal" | "true" | null;
            visibleNode: components["schemas"]["NodeViewDto"] | null;
            visibleChoices: components["schemas"]["ChoiceViewDto"][];
            fragments: components["schemas"]["FragmentViewDto"][];
            /**
             * @description 本次操作新获得的碎片 ID（无则为空数组）
             * @example []
             */
            newFragmentIds: string[];
        };
        CurrentPlaythroughResponseDto: {
            /**
             * @description 是否存在 active 存档（ended 存档仍会通过 playthrough 返回用于展示结局）
             * @example true
             */
            hasActivePlaythrough: boolean;
            /** @description 当前进度（优先 active；无 active 时返回最近一次 ended 存档） */
            playthrough: components["schemas"]["PlaythroughStateDto"] | null;
        };
        ProgressFragmentDto: {
            /** @example frag_library_notice */
            id: string;
            /** @example 褪色社团海报 */
            name: string;
            description: string | null;
            /** @example 1 */
            sortOrder: number;
            /**
             * @description 当前玩家是否已收集该碎片
             * @example false
             */
            collected: boolean;
        };
        ProgressZoneDto: {
            /** @example zone_library_notice */
            id: string;
            /** @example 查看公告栏 */
            prompt: string;
            /** @example node_library_01 */
            entryNodeId: string;
            /** @example node_library_done */
            completedNodeId: string;
            /**
             * @description 当前玩家是否已完成该触发区（入口节点已被消耗）
             * @example false
             */
            completed: boolean;
        };
        ProgressLocationDto: {
            /** @example loc_library */
            id: string;
            /** @example 图书馆 */
            name: string;
            description: string | null;
            /**
             * @description 当前玩家是否到访过该地点（当前所在地点或历史 checkpoint 中出现过）
             * @example true
             */
            visited: boolean;
            /**
             * @description 已完成的触发区数量
             * @example 0
             */
            completedZones: number;
            /**
             * @description 当前布局的触发区总数
             * @example 1
             */
            totalZones: number;
            zones: components["schemas"]["ProgressZoneDto"][];
        };
        PlaythroughProgressDto: {
            /**
             * @description 是否存在 active 存档（ended 存档仍会返回其进度用于图鉴展示）
             * @example true
             */
            hasActivePlaythrough: boolean;
            /** @example 1 */
            playthroughId: string | null;
            /**
             * @example active
             * @enum {string|null}
             */
            status: "active" | "ended" | null;
            /** @example loc_library */
            currentLocationId: string | null;
            /**
             * @description 已收集碎片数量
             * @example 0
             */
            collectedFragmentCount: number;
            /**
             * @description 内容包中的碎片总数
             * @example 5
             */
            totalFragmentCount: number;
            /** @description 全量碎片图鉴（含未收集项，便于前端展示） */
            fragments: components["schemas"]["ProgressFragmentDto"][];
            /** @description 全部地点及其当前布局触发区的完成状态 */
            locations: components["schemas"]["ProgressLocationDto"][];
        };
        EnterLocationDto: {
            /**
             * @description 目标 playthrough ID（字符串形式的自增主键）
             * @example 1
             */
            playthroughId: string;
            /**
             * @description 目标地点业务 ID
             * @example loc_library
             */
            locationId: string;
            /**
             * @description 当前 playthrough 版本（乐观锁）
             * @example 1
             */
            expectedVersion: number;
        };
        SubmitChoiceDto: {
            /**
             * @description 目标 playthrough ID（字符串形式的自增主键）
             * @example 1
             */
            playthroughId: string;
            /**
             * @description 当前可见节点 ID
             * @example node_library_01
             */
            nodeId: string;
            /**
             * @description 所选选项 ID
             * @example choice_library_01_take
             */
            choiceId: string;
            /**
             * @description 当前 playthrough 版本（乐观锁）
             * @example 2
             */
            expectedVersion: number;
            /**
             * @description 幂等键（每次点击新生成，重试沿用原键与原请求体）
             * @example ck_library_01_take_0001
             */
            idempotencyKey: string;
        };
        InteractTriggerDto: {
            /**
             * @description 目标 playthrough ID（字符串形式的自增主键）
             * @example 1
             */
            playthroughId: string;
            /**
             * @description 当前 playthrough 版本（乐观锁）
             * @example 1
             */
            expectedVersion: number;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    HealthController_getHealth: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    /** @description 请求追踪 ID */
                    "X-Request-Id"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HealthResponseDto"];
                };
            };
            /** @description 统一错误响应（诊断用） */
            500: {
                headers: {
                    /** @description 请求追踪 ID */
                    "X-Request-Id"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    HealthController_getReady: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    /** @description 请求追踪 ID */
                    "X-Request-Id"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HealthResponseDto"];
                };
            };
            /** @description 数据库未就绪（SERVICE_UNAVAILABLE） */
            503: {
                headers: {
                    /** @description 请求追踪 ID */
                    "X-Request-Id"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    AuthController_login: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LoginDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionResponseDto"];
                };
            };
            /** @description 请求参数校验失败（VALIDATION_FAILED） */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 用户名或密码错误（INVALID_CREDENTIALS） */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 登录尝试过于频繁（TOO_MANY_ATTEMPTS） */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    AuthController_getSession: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionResponseDto"];
                };
            };
        };
    };
    AuthController_logout: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description 已登出 */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description CSRF 校验失败（CSRF_INVALID） */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    LocationController_list: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LocationDto"][];
                };
            };
            /** @description 未认证（UNAUTHENTICATED） */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 数据完整性错误（DATA_INTEGRITY_ERROR） */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    LocationController_getLayout: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description 地点业务 ID */
                locationId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SceneLayoutDto"];
                };
            };
            /** @description 参数校验失败（VALIDATION_FAILED） */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 未认证（UNAUTHENTICATED） */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 地点不存在（LOCATION_NOT_FOUND） */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 数据完整性错误（DATA_INTEGRITY_ERROR） */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    PlaythroughController_createNew: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlaythroughStateDto"];
                };
            };
            /** @description 请求参数校验失败（VALIDATION_FAILED） */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 未认证（UNAUTHENTICATED） */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description CSRF 校验失败（CSRF_INVALID） */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 已有进行中的游戏（ACTIVE_PLAYTHROUGH_EXISTS） */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 数据完整性错误（DATA_INTEGRITY_ERROR） */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    PlaythroughController_getCurrent: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CurrentPlaythroughResponseDto"];
                };
            };
            /** @description 未认证（UNAUTHENTICATED） */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 存档归属不匹配（PLAYTHROUGH_FORBIDDEN） */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 存档/布局兼容失败（SAVE_SCHEMA_UNSUPPORTED / SAVE_CONTENT_INCOMPATIBLE / LAYOUT_INCOMPATIBLE / LAYOUT_SCHEMA_UNSUPPORTED） */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description checkpoint 与事实源不一致（DATA_INTEGRITY_ERROR） */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    PlaythroughController_getProgress: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlaythroughProgressDto"];
                };
            };
            /** @description 未认证（UNAUTHENTICATED） */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 存档归属不匹配（PLAYTHROUGH_FORBIDDEN） */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 存档/布局兼容失败（SAVE_SCHEMA_UNSUPPORTED / SAVE_CONTENT_INCOMPATIBLE / LAYOUT_INCOMPATIBLE / LAYOUT_SCHEMA_UNSUPPORTED） */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description checkpoint 与事实源不一致（DATA_INTEGRITY_ERROR） */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    PlaythroughController_enterLocation: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EnterLocationDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlaythroughStateDto"];
                };
            };
            /** @description 请求参数校验失败（VALIDATION_FAILED） */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 未认证（UNAUTHENTICATED） */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description CSRF 校验失败（CSRF_INVALID）或存档非当前用户（PLAYTHROUGH_FORBIDDEN） */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 没有进行中的游戏（PLAYTHROUGH_NOT_FOUND）或地点不存在（LOCATION_NOT_FOUND） */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 版本冲突（VERSION_CONFLICT） */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 状态非法（INVALID_STATE） */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 数据完整性错误（DATA_INTEGRITY_ERROR） */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    PlaythroughController_submitChoice: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SubmitChoiceDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlaythroughStateDto"];
                };
            };
            /** @description 请求参数校验失败（VALIDATION_FAILED） */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 未认证（UNAUTHENTICATED） */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description CSRF 校验失败（CSRF_INVALID）或存档非当前用户（PLAYTHROUGH_FORBIDDEN） */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 没有进行中的游戏（PLAYTHROUGH_NOT_FOUND）、节点不存在（NODE_NOT_FOUND）或选项不存在（CHOICE_NOT_FOUND） */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 版本冲突（VERSION_CONFLICT）、幂等键同键异体（IDEMPOTENCY_CONFLICT）或幂等响应版本不受支持（IDEMPOTENCY_RESPONSE_UNSUPPORTED） */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 状态非法（INVALID_STATE）、非法选项（ILLEGAL_CHOICE）、前置条件不满足（PREREQUISITE_NOT_MET）或重复消耗节点（NODE_ALREADY_CONSUMED） */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 数据完整性错误（DATA_INTEGRITY_ERROR） */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
    TriggerController_interact: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description 触发区业务 ID（布局 triggerZones[].id） */
                triggerId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["InteractTriggerDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlaythroughStateDto"];
                };
            };
            /** @description 参数校验失败（VALIDATION_FAILED） */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 未认证（UNAUTHENTICATED） */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description CSRF 校验失败（CSRF_INVALID）或存档非当前用户（PLAYTHROUGH_FORBIDDEN） */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 没有进行中的游戏（PLAYTHROUGH_NOT_FOUND）或触发区不存在（TRIGGER_NOT_FOUND） */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 版本冲突（VERSION_CONFLICT） */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 当前正在其他对话中或存档已结束（INVALID_STATE） */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
            /** @description 数据完整性错误（DATA_INTEGRITY_ERROR） */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponseDto"];
                };
            };
        };
    };
}
