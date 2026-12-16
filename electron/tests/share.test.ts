import { describe, expect, it } from "vitest"
import { type HistoryItem, type WirePlan } from "@shared/models"
import { buildCurlCommand, buildExchangeText } from "@core/share"

describe("Share formatting", () => {
    const login: WirePlan = {
        url: "https://x.dev/login?a=1",
        method: "POST",
        headers: {
            Authorization: "Bearer abc.def",
            "Content-Type": "application/json",
        },
        body: '{"user_name":"me","password":"it\'s secret"}',
    }

    it("curl is exactly what was sent quoted for the shell", () => {
        const curl = buildCurlCommand(login)
        expect(curl.startsWith("curl -X POST 'https://x.dev/login?a=1'")).toBe(true)
        expect(curl).toContain("-H 'Authorization: Bearer abc.def'")
        expect(curl).toContain("-H 'Content-Type: application/json'")
        expect(curl).toContain("it'\\''s secret")
    })

    it("MCP becomes its JSON-RPC POST", () => {
        const call: WirePlan = {
            url: "http://localhost:7801/mcp",
            method: "POST",
            headers: {},
            mcp: { method: "tools/list", params: {} },
        }
        const curl = buildCurlCommand(call)
        expect(curl).toContain("-X POST")
        expect(curl).toContain("Accept: application/json, text/event-stream")
        expect(curl).toContain('"method":"tools/list"')
        expect(curl).toContain('"jsonrpc":"2.0"')
    })

    it("exchange has request then response", () => {
        const item: HistoryItem = {
            id: "h-1",
            timestamp: Date.now(),
            name: "Login",
            method: "POST",
            url: login.url,
            resolved: login,
            response: {
                status: 200,
                statusText: "OK",
                headers: { "Set-Cookie": "s=1" },
                body: '{"token":"xyz"}',
                contentType: "application/json",
                timeMs: 12,
                sizeBytes: 15,
            },
        }
        const text = buildExchangeText(item)
        expect(text.startsWith("POST https://x.dev/login?a=1\n")).toBe(true)
        expect(text).toContain("Authorization: Bearer abc.def")
        expect(text).toContain("200 OK")
        expect(text).toContain("Set-Cookie: s=1")
        expect(text).toContain("xyz")
    })
})
