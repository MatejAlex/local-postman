import { type HistoryItem, type McpCall, type WirePlan } from "@shared/models"
import { formatSize, formatTime, prettyBody, prettyJson } from "./formatting"

function buildMcpBody(call: McpCall): string {
    return JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: call.method,
        params: call.params,
    })
}

function shellQuote(text: string): string {
    return `'${text.replace(/'/g, "'\\''")}'`
}

function hasHeaderIgnoreCase(headers: Record<string, string>, name: string): boolean {
    const target = name.toLowerCase()
    return Object.keys(headers).some((key) => key.toLowerCase() === target)
}

function getSortedHeaderKeys(headers: Record<string, string>): string[] {
    return Object.keys(headers).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
}

export function buildCurlCommand(plan: WirePlan): string {
    const headers: Record<string, string> = { ...plan.headers }
    let body = plan.body
    let method: string = plan.method

    if (plan.mcp !== undefined) {
        method = "POST"
        body = buildMcpBody(plan.mcp)
        if (!hasHeaderIgnoreCase(headers, "content-type")) {
            headers["Content-Type"] = "application/json"
        }
        if (!hasHeaderIgnoreCase(headers, "accept")) {
            headers["Accept"] = "application/json, text/event-stream"
        }
    }

    const lines = [`curl -X ${method} ${shellQuote(plan.url)}`]
    for (const key of getSortedHeaderKeys(headers)) {
        lines.push(`-H ${shellQuote(`${key}: ${headers[key]}`)}`)
    }
    if (body !== undefined && body.length > 0) {
        lines.push(`--data-raw ${shellQuote(body)}`)
    }
    return lines.join(" \\\n  ")
}

export function buildExchangeText(item: HistoryItem): string {
    function formatHeaders(headers: Record<string, string>): string[] {
        return getSortedHeaderKeys(headers).map((key) => `${key}: ${headers[key]}`)
    }

    const request = item.resolved
    const out: string[] = []
    if (request.mcp !== undefined) {
        out.push(`MCP ${request.mcp.method} ${request.url}`)
    } else {
        out.push(`${request.method} ${request.url}`)
    }
    out.push(...formatHeaders(request.headers))

    const sentBody = request.mcp !== undefined
        ? buildMcpBody(request.mcp)
        : (request.body ?? "")
    if (sentBody.trim().length > 0) {
        out.push("")
        out.push(prettyJson(sentBody))
    }

    out.push("")
    out.push("---")
    out.push("")

    const response = item.response
    if (response.status === 0) {
        out.push(`No response: ${response.error ?? "request failed"}`)
    } else {
        const status = `${response.status} ${response.statusText}`.trim()
        out.push(`${status}  (${formatTime(response.timeMs)}, ${formatSize(response.sizeBytes)})`)
        if (response.error !== undefined) {
            out.push(`Error: ${response.error}`)
        }
        out.push(...formatHeaders(response.headers))
        if (response.body.length > 0) {
            out.push("")
            out.push(prettyBody(response.body, response.contentType))
        }
    }

    return out.join("\n")
}
