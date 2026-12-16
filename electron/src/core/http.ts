import {
    CANCELLED_MESSAGE,
    createFailureResponse,
    type ApiResponse,
    type WirePlan,
} from "@shared/models"
import { RequestBuildError } from "./resolve"

export const REQUEST_TIMEOUT_SECONDS = 30
export const REQUEST_TIMEOUT_MS = REQUEST_TIMEOUT_SECONDS * 1000

const MAX_REDIRECTS = 5
const SENSITIVE_HEADERS = new Set(["authorization", "cookie", "proxy-authorization"])

export interface WireRequest {
    url: URL
    method: string
    headers: Record<string, string>
    body?: Uint8Array
}

export interface WireResponse {
    status: number
    headers: Record<string, string>
    body: Uint8Array
}

export interface HttpTransport {
    perform: (request: WireRequest, signal?: AbortSignal) => Promise<WireResponse>
}

export type SendErrorKind = "tooManyRedirects" | "nonHTTPRedirect" | "timedOut"

export class SendError extends Error {
    readonly kind: SendErrorKind

    constructor(kind: SendErrorKind) {
        const messageByKind: Record<SendErrorKind, string> = {
            tooManyRedirects: "Too many redirects",
            nonHTTPRedirect: "Redirect to non-http(s) URL",
            timedOut: `Request timed out after ${REQUEST_TIMEOUT_SECONDS}s`,
        }
        super(messageByKind[kind])
        this.name = "SendError"
        this.kind = kind
    }
}

export function decodeWireBody(body: Uint8Array): string {
    return new TextDecoder().decode(body)
}

export function encodeWireBody(text: string): Uint8Array {
    return new TextEncoder().encode(text)
}

export function parseHttpUrl(text: string): URL {
    let parsed: URL
    try {
        parsed = new URL(text.trim())
    } catch {
        throw new RequestBuildError("URL must be an absolute http(s) address.")
    }
    const protocol = parsed.protocol.toLowerCase()
    if (!parsed.hostname) {
        throw new RequestBuildError("URL must be an absolute http(s) address.")
    }
    if (protocol !== "http:" && protocol !== "https:") {
        throw new RequestBuildError("Only http(s) URLs are supported.")
    }
    return parsed
}

function getOriginKey(url: URL): string {
    return `${url.protocol.toLowerCase()}//${url.hostname.toLowerCase()}:${url.port}`
}

function stripSensitiveHeaders(headers: Record<string, string>): Record<string, string> {
    const filtered: Record<string, string> = {}
    for (const [key, value] of Object.entries(headers)) {
        if (!SENSITIVE_HEADERS.has(key.toLowerCase())) {
            filtered[key] = value
        }
    }
    return filtered
}

export async function performFollowingRedirects(
    start: WireRequest,
    transport: HttpTransport,
    signal?: AbortSignal,
): Promise<WireResponse> {
    let current: WireRequest = {
        url: start.url,
        method: start.method,
        headers: { ...start.headers },
        body: start.body,
    }

    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
        const response = await transport.perform(current, signal)
        const location = response.headers["location"]
        if (response.status < 300 || response.status >= 400 || location === undefined) {
            return response
        }
        if (hop === MAX_REDIRECTS) {
            throw new SendError("tooManyRedirects")
        }

        let nextUrl: URL
        try {
            nextUrl = new URL(location, current.url)
        } catch {
            throw new SendError("nonHTTPRedirect")
        }
        const protocol = nextUrl.protocol.toLowerCase()
        if (protocol !== "http:" && protocol !== "https:") {
            throw new SendError("nonHTTPRedirect")
        }

        if (getOriginKey(nextUrl) !== getOriginKey(current.url)) {
            current.headers = stripSensitiveHeaders(current.headers)
        }
        if (response.status === 303 || ((response.status === 301 || response.status === 302) && current.method === "POST")) {
            current.method = "GET"
            current.body = undefined
        }
        current.url = nextUrl
    }

    throw new SendError("tooManyRedirects")
}

const REASON_PHRASES: Record<number, string> = {
    200: "OK",
    201: "Created",
    202: "Accepted",
    204: "No Content",
    301: "Moved Permanently",
    302: "Found",
    303: "See Other",
    304: "Not Modified",
    307: "Temporary Redirect",
    308: "Permanent Redirect",
    400: "Bad Request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Not Found",
    405: "Method Not Allowed",
    406: "Not Acceptable",
    408: "Request Timeout",
    409: "Conflict",
    410: "Gone",
    413: "Payload Too Large",
    415: "Unsupported Media Type",
    422: "Unprocessable Entity",
    429: "Too Many Requests",
    500: "Internal Server Error",
    501: "Not Implemented",
    502: "Bad Gateway",
    503: "Service Unavailable",
    504: "Gateway Timeout",
}

export function getReasonPhrase(status: number): string {
    return REASON_PHRASES[status] ?? ""
}

export function getErrorMessage(error: unknown): string {
    if (error instanceof SendError) {
        return error.message
    }
    if (error instanceof DOMException) {
        if (error.name === "TimeoutError") {
            return new SendError("timedOut").message
        }
        if (error.name === "AbortError") {
            return CANCELLED_MESSAGE
        }
    }
    if (error instanceof Error) {
        if (error.name === "TimeoutError") {
            return new SendError("timedOut").message
        }
        if (error.name === "AbortError") {
            return CANCELLED_MESSAGE
        }
        return error.message
    }
    return "Request failed"
}

export function createCombinedSignal(timeoutMs: number, externalSignal?: AbortSignal): AbortSignal {
    const timeoutSignal = AbortSignal.timeout(timeoutMs)
    if (!externalSignal) {
        return timeoutSignal
    }
    return AbortSignal.any([externalSignal, timeoutSignal])
}

export async function sendHttp(
    plan: WirePlan,
    transport: HttpTransport,
    signal?: AbortSignal,
): Promise<ApiResponse> {
    const started = performance.now()
    let url: URL
    try {
        url = parseHttpUrl(plan.url)
    } catch (error) {
        return createFailureResponse(getErrorMessage(error))
    }

    const body = plan.method === "GET" || plan.method === "HEAD" || plan.body === undefined
        ? undefined
        : encodeWireBody(plan.body)

    const wire: WireRequest = {
        url,
        method: plan.method,
        headers: plan.headers,
        body,
    }

    const combinedSignal = createCombinedSignal(REQUEST_TIMEOUT_MS, signal)
    try {
        const response = await performFollowingRedirects(wire, transport, combinedSignal)
        const text = decodeWireBody(response.body)
        return {
            status: response.status,
            statusText: getReasonPhrase(response.status),
            headers: response.headers,
            body: text,
            contentType: response.headers["content-type"] ?? "",
            timeMs: performance.now() - started,
            sizeBytes: response.body.byteLength,
        }
    } catch (error) {
        return createFailureResponse(getErrorMessage(error), performance.now() - started)
    }
}
