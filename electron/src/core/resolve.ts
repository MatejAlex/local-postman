import {
    getGroupVariables,
    getMcpTargetLabel,
    getRequestAuth,
    getRequestMcp,
    isActiveKeyValue,
    isMcpMethodWithArguments,
    isMcpRequest,
    type ApiRequest,
    type BasicAuth,
    type CollectionAuth,
    type KeyValue,
    type McpConfig,
    type RequestGroup,
    type WirePlan,
} from "@shared/models"

export type Variables = Record<string, string>

export class RequestBuildError extends Error {
    constructor(message: string) {
        super(message)
        this.name = "RequestBuildError"
    }
}

const VARIABLE_PATTERN = /\{\{\s*([A-Za-z0-9_.\-]+)\s*\}\}/g

export function buildVariableMap(rows: KeyValue[]): Variables {
    const map: Variables = {}
    for (const row of rows) {
        if (isActiveKeyValue(row)) {
            map[row.key] = row.value
        }
    }
    return map
}

export function getRequestVariables(group: RequestGroup | null | undefined): Variables {
    if (!group) {
        return {}
    }
    return buildVariableMap(getGroupVariables(group))
}

export function substitute(text: string, vars: Variables): string {
    if (!text.includes("{{")) {
        return text
    }
    return text.replace(VARIABLE_PATTERN, (fullMatch, key: string) => {
        if (Object.prototype.hasOwnProperty.call(vars, key)) {
            return vars[key]
        }
        return fullMatch
    })
}

export function getUndefinedVariables(text: string, vars: Variables): string[] {
    if (!text.includes("{{")) {
        return []
    }
    const missing: string[] = []
    for (const match of text.matchAll(VARIABLE_PATTERN)) {
        const key = match[1]
        if (!Object.prototype.hasOwnProperty.call(vars, key) && !missing.includes(key)) {
            missing.push(key)
        }
    }
    return missing
}

export function buildUrl(url: string, params: KeyValue[], vars: Variables): string {
    const substituted = substitute(url, vars)
    const active = params.filter(isActiveKeyValue)
    if (active.length === 0) {
        return substituted
    }
    const separator = substituted.includes("?") ? "&" : "?"
    const query = active
        .map((param) => {
            const encodedKey = encodeURIComponent(substitute(param.key, vars))
            const encodedValue = encodeURIComponent(substitute(param.value, vars))
            return `${encodedKey}=${encodedValue}`
        })
        .join("&")
    return `${substituted}${separator}${query}`
}

function encodeUtf8Base64(text: string): string {
    const bytes = new TextEncoder().encode(text)
    let binary = ""
    for (const byte of bytes) {
        binary += String.fromCharCode(byte)
    }
    return btoa(binary)
}

export function getBasicAuthHeader(basic: BasicAuth, vars: Variables): string | null {
    const username = substitute(basic.username, vars)
    const password = substitute(basic.password, vars)
    if (username.length === 0 && password.length === 0) {
        return null
    }
    const pair = `${username}:${password}`
    if (basic.base64) {
        return `Basic ${encodeUtf8Base64(pair)}`
    }
    return `Basic ${pair}`
}

export function getAuthHeader(
    request: ApiRequest,
    collectionAuth: CollectionAuth | null | undefined,
    vars: Variables,
): string | null {
    const auth = getRequestAuth(request)
    if (auth.mode === "none") {
        return null
    }
    if (auth.mode === "basic") {
        return getBasicAuthHeader(auth.basic, vars)
    }
    if (!collectionAuth || collectionAuth.mode !== "basic") {
        return null
    }
    return getBasicAuthHeader(collectionAuth.basic, vars)
}

function hasHeaderIgnoreCase(headers: Record<string, string>, name: string): boolean {
    const target = name.toLowerCase()
    for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === target) {
            return true
        }
    }
    return false
}

export function buildMcpParams(config: McpConfig): Record<string, unknown> {
    const method = config.method
    const target = config.target.trim()
    const targetLabel = getMcpTargetLabel(method)

    if (targetLabel !== null && target.length === 0) {
        throw new RequestBuildError(`${targetLabel} is required for ${method}.`)
    }

    let args: Record<string, unknown> = {}
    if (isMcpMethodWithArguments(method) && config.args.trim().length > 0) {
        let parsed: unknown
        try {
            parsed = JSON.parse(config.args)
        } catch {
            throw new RequestBuildError("Arguments are not valid JSON.")
        }
        if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new RequestBuildError('Arguments must be a JSON object, e.g. {"query": "payrun"}.')
        }
        args = Object.fromEntries(Object.entries(parsed))
    }

    if (method === "tools/call" || method === "prompts/get") {
        return { name: target, arguments: args }
    }
    if (method === "resources/read") {
        return { uri: target }
    }
    return {}
}

export function buildHttpWirePlan(request: ApiRequest, group: RequestGroup | null | undefined): WirePlan {
    const vars = getRequestVariables(group)
    const url = buildUrl(request.url, request.params, vars)

    const headers: Record<string, string> = {}
    for (const header of request.headers) {
        if (isActiveKeyValue(header)) {
            headers[substitute(header.key, vars)] = substitute(header.value, vars)
        }
    }

    if (!hasHeaderIgnoreCase(headers, "authorization")) {
        const authValue = getAuthHeader(request, group?.auth, vars)
        if (authValue !== null) {
            headers["Authorization"] = authValue
        }
    }

    let body: string | undefined
    if (request.method !== "GET" && request.method !== "HEAD" && request.bodyType !== "none") {
        body = substitute(request.body, vars)
        if (!hasHeaderIgnoreCase(headers, "content-type")) {
            headers["Content-Type"] = request.bodyType === "json"
                ? "application/json"
                : "text/plain;charset=UTF-8"
        }
    }

    return {
        url,
        method: request.method,
        headers,
        body,
    }
}

export function buildMcpWirePlan(request: ApiRequest, group: RequestGroup | null | undefined): WirePlan {
    const vars = getRequestVariables(group)
    const rawConfig = getRequestMcp(request)
    const config: McpConfig = {
        method: rawConfig.method,
        target: substitute(rawConfig.target, vars),
        args: substitute(rawConfig.args, vars),
    }

    const params = buildMcpParams(config)
    const plainRequest: ApiRequest = {
        ...request,
        bodyType: "none",
    }
    const plan = buildHttpWirePlan(plainRequest, group)
    return {
        url: plan.url,
        method: "POST",
        headers: plan.headers,
        mcp: {
            method: config.method,
            params,
        },
    }
}

export function buildWirePlan(request: ApiRequest, group: RequestGroup | null | undefined): WirePlan {
    if (isMcpRequest(request)) {
        return buildMcpWirePlan(request, group)
    }
    return buildHttpWirePlan(request, group)
}
