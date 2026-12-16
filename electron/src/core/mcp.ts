import {
    APP_VERSION,
    createFailureResponse,
    type ApiResponse,
    type McpCall,
    type WirePlan,
} from "@shared/models"
import { prettyJson } from "./formatting"
import {
    createCombinedSignal,
    decodeWireBody,
    encodeWireBody,
    getErrorMessage,
    getReasonPhrase,
    parseHttpUrl,
    performFollowingRedirects,
    REQUEST_TIMEOUT_MS,
    REQUEST_TIMEOUT_SECONDS,
    SendError,
    sendHttp,
    type HttpTransport,
} from "./http"

export const MCP_PROTOCOL_VERSION = "2025-06-18"
export const MCP_ACCEPT = "application/json, text/event-stream"

interface McpHop {
    status: number
    headers: Record<string, string>
    raw: string
    payload: string | null
    json: unknown
}

function tryParseJson(text: string): unknown {
    try {
        return JSON.parse(text)
    } catch {
        return undefined
    }
}

export function extractMcpPayload(text: string, contentType: string): string | null {
    if (!contentType.toLowerCase().includes("text/event-stream")) {
        return tryParseJson(text) !== undefined ? text : null
    }

    let last: string | null = null
    for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine
        if (!line.startsWith("data:")) {
            continue
        }
        const chunk = line.slice(5).trim()
        if (chunk.length > 0 && tryParseJson(chunk) !== undefined) {
            last = chunk
        }
    }
    return last
}

export function getRpcError(json: unknown): string | null {
    if (json === null || typeof json !== "object" || Array.isArray(json)) {
        return null
    }
    const record = Object.fromEntries(Object.entries(json))
    const err = record["error"]
    if (err === null || typeof err !== "object" || Array.isArray(err)) {
        return null
    }
    const fields = Object.fromEntries(Object.entries(err))
    const rawCode = fields["code"]
    const code = typeof rawCode === "number" ? String(rawCode) : "?"
    const rawMessage = fields["message"]
    const message = typeof rawMessage === "string" ? rawMessage : JSON.stringify(err)
    return `MCP error ${code}: ${message}`
}

async function postMcpMessage(
    url: URL,
    headers: Record<string, string>,
    message: Record<string, unknown>,
    transport: HttpTransport,
    signal: AbortSignal,
): Promise<McpHop> {
    const allHeaders: Record<string, string> = {
        ...headers,
        "Content-Type": "application/json",
        Accept: MCP_ACCEPT,
    }
    const response = await performFollowingRedirects(
        {
            url,
            method: "POST",
            headers: allHeaders,
            body: encodeWireBody(JSON.stringify(message)),
        },
        transport,
        signal,
    )
    const raw = decodeWireBody(response.body)
    const payload = raw.trim().length === 0
        ? null
        : extractMcpPayload(raw, response.headers["content-type"] ?? "")
    const json = payload !== null ? tryParseJson(payload) : undefined
    return {
        status: response.status,
        headers: response.headers,
        raw,
        payload,
        json,
    }
}

export async function sendMcp(
    urlText: string,
    headers: Record<string, string>,
    call: McpCall,
    transport: HttpTransport,
    signal?: AbortSignal,
): Promise<ApiResponse> {
    const started = performance.now()
    let url: URL
    try {
        url = parseHttpUrl(urlText)
    } catch (error) {
        return createFailureResponse(getErrorMessage(error))
    }

    const combinedSignal = createCombinedSignal(REQUEST_TIMEOUT_MS, signal)
    try {
        const initHop = await postMcpMessage(
            url,
            headers,
            {
                jsonrpc: "2.0",
                id: 1,
                method: "initialize",
                params: {
                    protocolVersion: MCP_PROTOCOL_VERSION,
                    capabilities: {},
                    clientInfo: { name: "local-postman", version: APP_VERSION },
                },
            },
            transport,
            combinedSignal,
        )

        if (initHop.status >= 400) {
            const why = initHop.status === 401 || initHop.status === 403
                ? `the server rejected the credentials (${initHop.status})`
                : `the server answered ${initHop.status}`
            return {
                status: initHop.status,
                statusText: getReasonPhrase(initHop.status),
                headers: initHop.headers,
                body: initHop.raw,
                contentType: initHop.headers["content-type"] ?? "",
                timeMs: performance.now() - started,
                sizeBytes: encodeWireBody(initHop.raw).byteLength,
                error: `MCP initialize failed: ${why}.`,
            }
        }

        const refusal = getRpcError(initHop.json)
        if (refusal !== null) {
            const shown = initHop.payload !== null ? prettyJson(initHop.payload) : initHop.raw
            return {
                status: initHop.status,
                statusText: getReasonPhrase(initHop.status),
                headers: initHop.headers,
                body: shown,
                contentType: "application/json",
                timeMs: performance.now() - started,
                sizeBytes: encodeWireBody(shown).byteLength,
                error: `initialize refused: ${refusal}`,
            }
        }

        const sessionId = initHop.headers["mcp-session-id"]
        const sessionHeaders: Record<string, string> = {
            ...headers,
            "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
        }
        if (sessionId !== undefined) {
            sessionHeaders["Mcp-Session-Id"] = sessionId
        }

        await postMcpMessage(
            url,
            sessionHeaders,
            {
                jsonrpc: "2.0",
                method: "notifications/initialized",
            },
            transport,
            combinedSignal,
        )

        const callHop = await postMcpMessage(
            url,
            sessionHeaders,
            {
                jsonrpc: "2.0",
                id: 2,
                method: call.method,
                params: call.params,
            },
            transport,
            combinedSignal,
        )

        if (sessionId !== undefined) {
            try {
                await transport.perform(
                    {
                        url,
                        method: "DELETE",
                        headers: sessionHeaders,
                    },
                    combinedSignal,
                )
            } catch {
                // Best-effort session teardown.
            }
        }

        const shown = callHop.payload !== null ? prettyJson(callHop.payload) : callHop.raw
        const callError = getRpcError(callHop.json)
        const response: ApiResponse = {
            status: callHop.status,
            statusText: getReasonPhrase(callHop.status),
            headers: callHop.headers,
            body: shown,
            contentType: "application/json",
            timeMs: performance.now() - started,
            sizeBytes: encodeWireBody(shown).byteLength,
        }
        if (callError !== null) {
            response.error = callError
        }
        return response
    } catch (error) {
        const isTimeout = (error instanceof SendError && error.kind === "timedOut")
            || (error instanceof Error && error.name === "TimeoutError")
        if (isTimeout) {
            return createFailureResponse(
                `MCP call timed out after ${REQUEST_TIMEOUT_SECONDS}s`,
                performance.now() - started,
            )
        }
        return createFailureResponse(getErrorMessage(error), performance.now() - started)
    }
}

export async function sendWirePlan(
    plan: WirePlan,
    transport: HttpTransport,
    signal?: AbortSignal,
): Promise<ApiResponse> {
    if (plan.mcp !== undefined) {
        return sendMcp(plan.url, plan.headers, plan.mcp, transport, signal)
    }
    return sendHttp(plan, transport, signal)
}
