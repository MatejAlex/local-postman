import { z } from "zod"

export const APP_VERSION = "3.0.0"

export const HISTORY_LIMIT = 50

export const CANCELLED_MESSAGE = "Request cancelled"

export const COLLECTION_COLORS = [
    "#22c55e",
    "#3b82f6",
    "#f59e0b",
    "#ef4444",
    "#a855f7",
    "#14b8a6",
    "#6b7280",
] as const

export const HTTP_METHODS = [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "HEAD",
    "OPTIONS",
] as const

export const MCP_METHODS = [
    "tools/list",
    "tools/call",
    "prompts/list",
    "prompts/get",
    "resources/list",
    "resources/read",
    "ping",
] as const

export const httpMethodSchema = z.enum(HTTP_METHODS)
export type HttpMethod = z.infer<typeof httpMethodSchema>

export const requestKindSchema = z.enum(["http", "mcp"])
export type RequestKind = z.infer<typeof requestKindSchema>

export const bodyTypeSchema = z.enum(["none", "json", "raw"])
export type BodyType = z.infer<typeof bodyTypeSchema>

export const mcpMethodSchema = z.enum(MCP_METHODS)
export type McpMethod = z.infer<typeof mcpMethodSchema>

export const keyValueSchema = z.object({
    key: z.string(),
    value: z.string(),
    enabled: z.boolean(),
})
export type KeyValue = z.infer<typeof keyValueSchema>

export const authModeSchema = z.enum(["none", "basic"])
export type AuthMode = z.infer<typeof authModeSchema>

export const requestAuthModeSchema = z.enum(["inherit", "none", "basic"])
export type RequestAuthMode = z.infer<typeof requestAuthModeSchema>

export const basicAuthSchema = z.object({
    username: z.string(),
    password: z.string(),
    base64: z.boolean(),
})
export type BasicAuth = z.infer<typeof basicAuthSchema>

export const collectionAuthSchema = z.object({
    mode: authModeSchema,
    basic: basicAuthSchema,
})
export type CollectionAuth = z.infer<typeof collectionAuthSchema>

export const requestAuthSchema = z.object({
    mode: requestAuthModeSchema,
    basic: basicAuthSchema,
})
export type RequestAuth = z.infer<typeof requestAuthSchema>

export const mcpConfigSchema = z.object({
    method: mcpMethodSchema,
    target: z.string(),
    args: z.string(),
})
export type McpConfig = z.infer<typeof mcpConfigSchema>

export const apiRequestSchema = z.object({
    id: z.string(),
    name: z.string(),
    method: httpMethodSchema,
    url: z.string(),
    params: z.array(keyValueSchema),
    headers: z.array(keyValueSchema),
    body: z.string(),
    bodyType: bodyTypeSchema,
    auth: requestAuthSchema.optional(),
    kind: requestKindSchema.optional(),
    mcp: mcpConfigSchema.optional(),
})
export type ApiRequest = z.infer<typeof apiRequestSchema>

export const requestGroupSchema = z.object({
    id: z.string(),
    name: z.string(),
    requests: z.array(apiRequestSchema),
    auth: collectionAuthSchema.optional(),
    variables: z.array(keyValueSchema).optional(),
    color: z.string().optional(),
    order: z.number().int().optional(),
})
export type RequestGroup = z.infer<typeof requestGroupSchema>

export const apiResponseSchema = z.object({
    status: z.number().int(),
    statusText: z.string(),
    headers: z.record(z.string(), z.string()),
    body: z.string(),
    contentType: z.string(),
    timeMs: z.number(),
    sizeBytes: z.number().int(),
    error: z.string().optional(),
})
export type ApiResponse = z.infer<typeof apiResponseSchema>

export const mcpCallSchema = z.object({
    method: mcpMethodSchema,
    params: z.record(z.string(), z.unknown()),
})
export type McpCall = z.infer<typeof mcpCallSchema>

export const wirePlanSchema = z.object({
    url: z.string(),
    method: httpMethodSchema,
    headers: z.record(z.string(), z.string()),
    body: z.string().optional(),
    mcp: mcpCallSchema.optional(),
})
export type WirePlan = z.infer<typeof wirePlanSchema>

export const historyItemSchema = z.object({
    id: z.string(),
    timestamp: z.number(),
    name: z.string().optional(),
    method: httpMethodSchema,
    url: z.string(),
    resolved: wirePlanSchema,
    response: apiResponseSchema,
})
export type HistoryItem = z.infer<typeof historyItemSchema>

export const secretsMapSchema = z.record(z.string(), z.string())
export type SecretsMap = z.infer<typeof secretsMapSchema>

export const storageSnapshotSchema = z.object({
    groups: z.array(requestGroupSchema),
    history: z.array(historyItemSchema),
    problems: z.array(z.string()),
    storageDir: z.string(),
})
export type StorageSnapshot = z.infer<typeof storageSnapshotSchema>

export const appearanceSchema = z.enum(["system", "light", "dark", "black"])
export type Appearance = z.infer<typeof appearanceSchema>

export type NativeThemeSource = "system" | "light" | "dark"

export function toNativeThemeSource(appearance: Appearance): NativeThemeSource {
    return appearance === "black" ? "dark" : appearance
}

export function newId(prefix: string): string {
    const ms = Date.now()
    const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789"
    let suffix = ""
    for (let i = 0; i < 5; i += 1) {
        const index = Math.floor(Math.random() * alphabet.length)
        suffix += alphabet[index]
    }
    return `${prefix}-${ms}-${suffix}`
}

export function createKeyValue(key = "", value = "", enabled = true): KeyValue {
    return { key, value, enabled }
}

export function createBasicAuth(username = "", password = "", base64 = true): BasicAuth {
    return { username, password, base64 }
}

export function createCollectionAuth(mode: AuthMode = "none", basic: BasicAuth = createBasicAuth()): CollectionAuth {
    return { mode, basic }
}

export function createRequestAuth(mode: RequestAuthMode = "inherit", basic: BasicAuth = createBasicAuth()): RequestAuth {
    return { mode, basic }
}

export function createMcpConfig(method: McpMethod = "tools/list", target = "", args = ""): McpConfig {
    return { method, target, args }
}

export function createHttpRequest(overrides: Partial<ApiRequest> = {}): ApiRequest {
    return {
        id: newId("req"),
        name: "New Request",
        method: "GET",
        url: "",
        params: [],
        headers: [],
        body: "",
        bodyType: "none",
        auth: createRequestAuth(),
        ...overrides,
    }
}

export function createMcpRequest(overrides: Partial<ApiRequest> = {}): ApiRequest {
    return {
        id: newId("req"),
        name: "New MCP Request",
        method: "POST",
        url: "",
        params: [],
        headers: [],
        body: "",
        bodyType: "none",
        auth: createRequestAuth(),
        kind: "mcp",
        mcp: createMcpConfig(),
        ...overrides,
    }
}

export function createRequestGroup(overrides: Partial<RequestGroup> = {}): RequestGroup {
    return {
        id: newId("group"),
        name: "New Collection",
        requests: [],
        auth: createCollectionAuth(),
        variables: [],
        color: COLLECTION_COLORS[0],
        ...overrides,
    }
}

export function createFailureResponse(message: string, timeMs = 0): ApiResponse {
    return {
        status: 0,
        statusText: "",
        headers: {},
        body: "",
        contentType: "",
        timeMs,
        sizeBytes: 0,
        error: message,
    }
}

export function duplicateRequest(request: ApiRequest): ApiRequest {
    return {
        ...structuredClone(request),
        id: newId("req"),
        name: `${request.name} copy`,
    }
}

export function isActiveKeyValue(row: KeyValue): boolean {
    return row.enabled && row.key.trim().length > 0
}

export function getRequestKind(request: ApiRequest): RequestKind {
    return request.kind ?? "http"
}

export function isMcpRequest(request: ApiRequest): boolean {
    return getRequestKind(request) === "mcp"
}

export function getRequestAuth(request: ApiRequest): RequestAuth {
    return request.auth ?? createRequestAuth()
}

export function getRequestMcp(request: ApiRequest): McpConfig {
    return request.mcp ?? createMcpConfig()
}

export function getRequestBadge(request: ApiRequest): string {
    if (isMcpRequest(request)) {
        return "MCP"
    }
    return request.method
}

export function getGroupAuth(group: RequestGroup): CollectionAuth {
    return group.auth ?? createCollectionAuth()
}

export function getGroupVariables(group: RequestGroup): KeyValue[] {
    return group.variables ?? []
}

export function getActiveVariableCount(group: RequestGroup): number {
    return getGroupVariables(group).filter(isActiveKeyValue).length
}

export function isGroupConfigured(group: RequestGroup): boolean {
    return getGroupAuth(group).mode === "basic" || getActiveVariableCount(group) > 0
}

export function isBareFailure(response: ApiResponse): boolean {
    return response.error !== undefined && response.status === 0
}

export function isCancelledResponse(response: ApiResponse): boolean {
    return response.status === 0 && response.error === CANCELLED_MESSAGE
}

export function getHistoryBadge(item: HistoryItem): string {
    if (item.resolved.mcp !== undefined) {
        return "MCP"
    }
    return item.method
}

export function getHistoryDisplayName(item: HistoryItem): string {
    const trimmed = (item.name ?? "").trim()
    if (trimmed.length === 0) {
        return "Unnamed request"
    }
    return trimmed
}

export function getMcpTargetLabel(method: McpMethod): string | null {
    if (method === "tools/call") {
        return "Tool name"
    }
    if (method === "prompts/get") {
        return "Prompt name"
    }
    if (method === "resources/read") {
        return "Resource URI"
    }
    return null
}

export function isMcpMethodWithArguments(method: McpMethod): boolean {
    return method === "tools/call" || method === "prompts/get"
}

export function sortGroups(groups: RequestGroup[]): RequestGroup[] {
    return [...groups].sort((a, b) => {
        const orderA = a.order ?? Number.MAX_SAFE_INTEGER
        const orderB = b.order ?? Number.MAX_SAFE_INTEGER
        if (orderA !== orderB) {
            return orderA - orderB
        }
        return a.name.localeCompare(b.name)
    })
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
    if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
        return items
    }
    const next = [...items]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    return next
}

export function areSameUtf8Bytes(a: string, b: string): boolean {
    if (a.length !== b.length) {
        return false
    }
    return a === b
}
