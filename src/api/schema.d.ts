// 本文件由 scripts/generate-api.mjs 根据 openapi.json 自动生成，请勿手改。

export interface paths {
    "/api/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** 健康检查 */
        get: operations["HealthController_getHealth"];
        put?: never;
        post?: never;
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
}
