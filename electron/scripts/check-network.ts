// End-to-end check of the real transport, run under Electron.
//
// The vitest suite substitutes a fake transport, so it can prove the redirect
// loop is correct but never that Electron's own networking behaves the way the
// loop assumes. That gap is what let net.fetch ship with redirect "manual",
// where it rejects the whole request instead of handing back the 3xx. This
// check sends against throwaway local servers and asserts what comes out.
//
//   npm run check:network

import http from "http"
import { app } from "electron"
import { sendHttp } from "@core/http"
import { type WirePlan } from "@shared/models"
import { ElectronNetTransport } from "../src/main/transport"

const CREDENTIAL = "Basic c2VjcmV0"

interface Target {
    port: number
    close: () => void
}

function startServer(label: string): Promise<Target> {
    const server = http.createServer((request, response) => {
        const url = request.url ?? "/"

        if (url === "/plain") {
            response.writeHead(200, { "Content-Type": "text/plain" })
            response.end("plain body")
            return
        }
        if (url === "/same-origin") {
            response.writeHead(302, { Location: "/echo" })
            response.end()
            return
        }
        if (url.startsWith("/cross-origin-")) {
            const port = url.slice("/cross-origin-".length)
            response.writeHead(302, { Location: `http://127.0.0.1:${port}/echo` })
            response.end()
            return
        }
        if (url === "/see-other") {
            response.writeHead(303, { Location: "/echo" })
            response.end()
            return
        }
        if (url === "/loop") {
            response.writeHead(302, { Location: "/loop" })
            response.end()
            return
        }
        if (url === "/no-location") {
            response.writeHead(302, { "Content-Type": "text/plain" })
            response.end("a 302 with no Location")
            return
        }
        if (url === "/slow") {
            setTimeout(() => {
                response.writeHead(200)
                response.end("late")
            }, 5000)
            return
        }
        if (url === "/echo") {
            response.writeHead(200, { "Content-Type": "application/json" })
            response.end(
                JSON.stringify({
                    server: label,
                    method: request.method,
                    auth: request.headers.authorization ?? null,
                }),
            )
            return
        }

        response.writeHead(404)
        response.end()
    })

    return new Promise((resolve) => {
        server.listen(0, "127.0.0.1", () => {
            const address = server.address() as { port: number }
            resolve({ port: address.port, close: () => server.close() })
        })
    })
}

function buildPlan(url: string, method: "GET" | "POST"): WirePlan {
    return {
        url,
        method,
        headers: { Authorization: CREDENTIAL, Accept: "*/*" },
        body: method === "POST" ? "payload" : undefined,
    }
}

/// A failed send has an empty body, which must read as a failed check rather
/// than crash the run: the message is the only clue to what broke.
function parseJsonBody(body: string): Record<string, unknown> {
    try {
        const parsed: unknown = JSON.parse(body)
        if (parsed !== null && typeof parsed === "object") {
            return parsed as Record<string, unknown>
        }
        return {}
    } catch {
        return {}
    }
}

const failures: string[] = []

function check(name: string, actual: unknown, expected: unknown): void {
    const actualText = JSON.stringify(actual)
    const expectedText = JSON.stringify(expected)
    if (actualText === expectedText) {
        console.log(`  ok    ${name}`)
        return
    }
    failures.push(`${name}: expected ${expectedText}, got ${actualText}`)
    console.log(`  FAIL  ${name}: expected ${expectedText}, got ${actualText}`)
}

async function run(): Promise<void> {
    const first = await startServer("first")
    const second = await startServer("second")
    const transport = new ElectronNetTransport()
    const base = `http://127.0.0.1:${first.port}`

    const plain = await sendHttp(buildPlan(`${base}/plain`, "GET"), transport)
    check("a plain request returns status and body", [plain.status, plain.body], [200, "plain body"])

    const sameOrigin = await sendHttp(buildPlan(`${base}/same-origin`, "GET"), transport)
    check(
        "a same-origin redirect is followed and keeps credentials",
        [sameOrigin.status, parseJsonBody(sameOrigin.body).auth ?? null],
        [200, CREDENTIAL],
    )

    const crossOrigin = await sendHttp(buildPlan(`${base}/cross-origin-${second.port}`, "GET"), transport)
    const crossBody = parseJsonBody(crossOrigin.body)
    check(
        "a cross-origin redirect is followed and drops credentials",
        [crossOrigin.status, crossBody.server ?? null, crossBody.auth ?? null],
        [200, "second", null],
    )

    const seeOther = await sendHttp(buildPlan(`${base}/see-other`, "POST"), transport)
    check("303 downgrades POST to GET", parseJsonBody(seeOther.body).method ?? null, "GET")

    const loop = await sendHttp(buildPlan(`${base}/loop`, "GET"), transport)
    check("an endless redirect stops", [loop.status, loop.error], [0, "Too many redirects"])

    const noLocation = await sendHttp(buildPlan(`${base}/no-location`, "GET"), transport)
    check(
        "a 3xx without Location is returned with its body",
        [noLocation.status, noLocation.body],
        [302, "a 302 with no Location"],
    )

    const controller = new AbortController()
    setTimeout(() => controller.abort(), 300)
    const cancelled = await sendHttp(buildPlan(`${base}/slow`, "GET"), transport, controller.signal)
    check("a cancelled request says so", [cancelled.status, cancelled.error], [0, "Request cancelled"])

    first.close()
    second.close()
}

async function main(): Promise<void> {
    await app.whenReady()
    console.log("network check")
    await run()
    if (failures.length > 0) {
        console.log(`\n${failures.length} failed`)
        app.exit(1)
        return
    }
    console.log("\nall passed")
    app.exit(0)
}

void main().catch((error: unknown) => {
    console.log("check crashed:", error instanceof Error ? error.message : String(error))
    app.exit(1)
})
