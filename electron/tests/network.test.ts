import { describe, expect, it } from "vitest"
import { type McpCall, type WirePlan } from "@shared/models"
import {
    decodeWireBody,
    encodeWireBody,
    performFollowingRedirects,
    type HttpTransport,
    type WireRequest,
    type WireResponse,
} from "@core/http"
import {
    extractMcpPayload,
    MCP_PROTOCOL_VERSION,
    sendMcp,
    sendWirePlan,
} from "@core/mcp"

class FakeTransport implements HttpTransport {
    readonly requests: WireRequest[] = []
    private readonly handler: (request: WireRequest, index: number) => WireResponse

    constructor(handler: (request: WireRequest, index: number) => WireResponse) {
        this.handler = handler
    }

    async perform(request: WireRequest): Promise<WireResponse> {
        const index = this.requests.length
        this.requests.push({
            ...request,
            headers: { ...request.headers },
        })
        return this.handler(request, index)
    }
}

function reply(status: number, body = "", headers: Record<string, string> = {}): WireResponse {
    return {
        status,
        headers,
        body: encodeWireBody(body),
    }
}

function parseBodyJson(request: WireRequest): Record<string, unknown> | null {
    if (request.body === undefined) {
        return null
    }
    return JSON.parse(decodeWireBody(request.body)) as Record<string, unknown>
}

describe("Redirects and HTTP sending", () => {
    it("cross-origin hop drops credentials", async () => {
        const fake = new FakeTransport((_req, index) => {
            if (index === 0) {
                return reply(302, "", { location: "https://other.dev/landing" })
            }
            return reply(200, "ok")
        })
        const start: WireRequest = {
            url: new URL("https://a.dev/x"),
            method: "GET",
            headers: { Authorization: "Basic x", Cookie: "c", Accept: "*/*" },
        }
        const response = await performFollowingRedirects(start, fake)
        expect(response.status).toBe(200)
        expect(fake.requests[1].url.toString()).toBe("https://other.dev/landing")
        expect(fake.requests[1].headers).toEqual({ Accept: "*/*" })
    })

    it("same-origin hop keeps credentials and 303 becomes GET", async () => {
        const fake = new FakeTransport((_req, index) => {
            if (index === 0) {
                return reply(303, "", { location: "/done" })
            }
            return reply(200)
        })
        const start: WireRequest = {
            url: new URL("https://a.dev/x"),
            method: "POST",
            headers: { Authorization: "t" },
            body: encodeWireBody("b"),
        }
        await performFollowingRedirects(start, fake)
        expect(fake.requests[1].method).toBe("GET")
        expect(fake.requests[1].body).toBeUndefined()
        expect(fake.requests[1].headers["Authorization"]).toBe("t")
        expect(fake.requests[1].url.toString()).toBe("https://a.dev/done")
    })

    it("stops after five redirects", async () => {
        const fake = new FakeTransport(() => reply(307, "", { location: "/again" }))
        const plan: WirePlan = { url: "https://a.dev/", method: "GET", headers: {} }
        const response = await sendWirePlan(plan, fake)
        expect(response.error).toBe("Too many redirects")
        expect(response.status).toBe(0)
        expect(fake.requests.length).toBe(6)
    })

    it("rejects redirect to non-http scheme", async () => {
        const fake = new FakeTransport(() => reply(302, "", { location: "file:///etc/passwd" }))
        const response = await sendWirePlan({ url: "https://a.dev/", method: "GET", headers: {} }, fake)
        expect(response.error).toBe("Redirect to non-http(s) URL")
        expect(response.status).toBe(0)
    })

    it("downgrades POST to GET on 301 and 302", async () => {
        const fake = new FakeTransport((_req, index) => {
            if (index === 0) {
                return reply(302, "", { location: "/next" })
            }
            return reply(200, "done")
        })
        await performFollowingRedirects(
            { url: new URL("https://a.dev/submit"), method: "POST", headers: {}, body: encodeWireBody("payload") },
            fake,
        )
        expect(fake.requests[1].method).toBe("GET")
        expect(fake.requests[1].body).toBeUndefined()
    })

    it("rejects non-HTTP URLs before sending", async () => {
        const fake = new FakeTransport(() => reply(200))
        const ftp = await sendWirePlan({ url: "ftp://a.dev", method: "GET", headers: {} }, fake)
        expect(ftp.error).toBe("Only http(s) URLs are supported.")

        const relative = await sendWirePlan({ url: "{{base}}/x", method: "GET", headers: {} }, fake)
        expect(relative.error).toBe("URL must be an absolute http(s) address.")
        expect(fake.requests.length).toBe(0)
    })

    it("reports status, body, and UTF-8 byte size", async () => {
        const fake = new FakeTransport(() => reply(404, "nope ✓", { "content-type": "text/plain" }))
        const response = await sendWirePlan({ url: "https://a.dev", method: "GET", headers: {} }, fake)
        expect(response.status).toBe(404)
        expect(response.statusText).toBe("Not Found")
        expect(response.body).toBe("nope ✓")
        expect(response.sizeBytes).toBe(8)
        expect(response.contentType).toBe("text/plain")
        expect(response.error).toBeUndefined()
    })
})

describe("MCP client", () => {
    const call: McpCall = { method: "tools/list", params: {} }

    it("runs the whole handshake and closes the session", async () => {
        const fake = new FakeTransport((_req, index) => {
            if (index === 0) {
                return reply(200, '{"jsonrpc":"2.0","id":1,"result":{}}', {
                    "content-type": "application/json",
                    "mcp-session-id": "s-1",
                })
            }
            if (index === 1) {
                return reply(202)
            }
            if (index === 2) {
                return reply(
                    200,
                    'event: message\r\ndata: {"jsonrpc":"2.0","id":2,"result":{"tools":[]}}\r\n\r\n',
                    { "content-type": "text/event-stream" },
                )
            }
            return reply(200)
        })

        const response = await sendMcp(
            "http://localhost:8000/mcp",
            { Authorization: "Basic x" },
            call,
            fake,
        )

        expect(response.error).toBeUndefined()
        expect(response.contentType).toBe("application/json")
        expect(response.body).toBe(
            '{\n  "jsonrpc": "2.0",\n  "id": 2,\n  "result": {\n    "tools": []\n  }\n}',
        )

        const sent = fake.requests
        expect(sent.map((r) => r.method)).toEqual(["POST", "POST", "POST", "DELETE"])
        expect(parseBodyJson(sent[0])?.["method"]).toBe("initialize")
        expect(parseBodyJson(sent[1])?.["method"]).toBe("notifications/initialized")
        expect(parseBodyJson(sent[1])?.["id"]).toBeUndefined()
        expect(parseBodyJson(sent[2])?.["method"]).toBe("tools/list")
        expect(sent[0].headers["Mcp-Session-Id"]).toBeUndefined()
        for (const later of sent.slice(1)) {
            expect(later.headers["Mcp-Session-Id"]).toBe("s-1")
            expect(later.headers["MCP-Protocol-Version"]).toBe(MCP_PROTOCOL_VERSION)
            expect(later.headers["Authorization"]).toBe("Basic x")
        }
        expect(sent[0].headers["Accept"]).toBe("application/json, text/event-stream")
    })

    it("stateless server gets no DELETE", async () => {
        const fake = new FakeTransport(() =>
            reply(200, '{"jsonrpc":"2.0","id":1,"result":{}}', { "content-type": "application/json" }),
        )
        await sendMcp("http://localhost/mcp", {}, call, fake)
        expect(fake.requests.length).toBe(3)
    })

    it("rejected credentials keep the server body", async () => {
        const fake = new FakeTransport(() =>
            reply(401, '{"detail":"bad token for user x"}', { "content-type": "application/json" }),
        )
        const response = await sendMcp("http://localhost/mcp", {}, call, fake)
        expect(response.status).toBe(401)
        expect(response.error).toBe("MCP initialize failed: the server rejected the credentials (401).")
        expect(response.body).toContain("bad token for user x")
        expect(fake.requests.length).toBe(1)
    })

    it("JSON-RPC error becomes the banner and keeps the payload", async () => {
        const fake = new FakeTransport((_req, index) => {
            if (index === 0) {
                return reply(200, '{"jsonrpc":"2.0","id":1,"result":{}}', {
                    "content-type": "application/json",
                })
            }
            return reply(
                200,
                '{"jsonrpc":"2.0","id":2,"error":{"code":-32601,"message":"Method not found"}}',
                { "content-type": "application/json" },
            )
        })
        const response = await sendMcp("http://localhost/mcp", {}, call, fake)
        expect(response.error).toBe("MCP error -32601: Method not found")
        expect(response.body).toContain("Method not found")
    })

    it("tool isError is a successful call", async () => {
        const fake = new FakeTransport((_req, index) => {
            if (index === 0) {
                return reply(200, '{"jsonrpc":"2.0","id":1,"result":{}}', {
                    "content-type": "application/json",
                })
            }
            return reply(
                200,
                '{"jsonrpc":"2.0","id":2,"result":{"isError":true,"content":[]}}',
                { "content-type": "application/json" },
            )
        })
        const response = await sendMcp("http://localhost/mcp", {}, call, fake)
        expect(response.error).toBeUndefined()
    })

    it("SSE payload takes the last parsable event", () => {
        const stream = ': ping\ndata: {"id":1}\n\ndata: not json\n\ndata: {"id":2}\n'
        expect(extractMcpPayload(stream, "text/event-stream; charset=utf-8")).toBe('{"id":2}')
        expect(extractMcpPayload("garbage", "application/json")).toBeNull()
    })
})
