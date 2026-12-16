import { net, session, type Session } from "electron"
import { type HttpTransport, type WireRequest, type WireResponse } from "@core/http"

// The transport performs exactly one exchange and never follows a redirect
// itself, so performFollowingRedirects can drop credentials when a hop changes
// origin. That rules out net.fetch: with redirect "manual" it rejects the whole
// request with "Redirect was cancelled" instead of handing back the 3xx, so the
// redirect loop never ran and every redirect surfaced as a failed request.
// net.request fires a "redirect" event carrying the status and headers, which is
// what the loop needs.

/// In-memory and cacheless, matching the ephemeral URLSession the Swift app
/// used: an API client must never answer from a cache or carry cookies between
/// sends.
const REQUEST_PARTITION = "local-postman-requests"

function flattenHeaders(headers: Record<string, string | string[]>): Record<string, string> {
    const flat: Record<string, string> = {}
    for (const [key, value] of Object.entries(headers)) {
        flat[key.toLowerCase()] = Array.isArray(value) ? value.join(", ") : value
    }
    return flat
}

function getAbortReason(signal: AbortSignal): Error {
    if (signal.reason instanceof Error) {
        return signal.reason
    }
    return new DOMException("The operation was aborted.", "AbortError")
}

export class ElectronNetTransport implements HttpTransport {
    private requestSession: Session | null = null

    /// Resolved on first use, never in the constructor: sessions only exist
    /// once the app is ready, and the transport is built at import time.
    private getSession(): Session {
        if (this.requestSession === null) {
            this.requestSession = session.fromPartition(REQUEST_PARTITION, { cache: false })
        }
        return this.requestSession
    }

    perform(request: WireRequest, signal?: AbortSignal): Promise<WireResponse> {
        return new Promise<WireResponse>((resolve, reject) => {
            if (signal?.aborted === true) {
                reject(getAbortReason(signal))
                return
            }

            const clientRequest = net.request({
                url: request.url.toString(),
                method: request.method,
                redirect: "manual",
                session: this.getSession(),
                useSessionCookies: false,
            })

            let settled = false

            function settle(finish: () => void): void {
                if (settled) {
                    return
                }
                settled = true
                signal?.removeEventListener("abort", handleAbort)
                finish()
            }

            function handleAbort(): void {
                settle(() => {
                    clientRequest.abort()
                    reject(getAbortReason(signal as AbortSignal))
                })
            }

            signal?.addEventListener("abort", handleAbort, { once: true })

            // A 3xx that carries a Location arrives here instead of as a
            // response, with no body. The loop only reads its status and
            // Location, and a 3xx without a Location never redirects, so it
            // still arrives as an ordinary response with its body intact.
            clientRequest.on("redirect", (statusCode, _method, _redirectUrl, responseHeaders) => {
                settle(() => {
                    clientRequest.abort()
                    resolve({
                        status: statusCode,
                        headers: flattenHeaders(responseHeaders),
                        body: new Uint8Array(),
                    })
                })
            })

            clientRequest.on("response", (response) => {
                const chunks: Buffer[] = []
                response.on("data", (chunk: Buffer) => {
                    chunks.push(chunk)
                })
                response.on("end", () => {
                    settle(() => {
                        resolve({
                            status: response.statusCode,
                            headers: flattenHeaders(response.headers),
                            body: new Uint8Array(Buffer.concat(chunks)),
                        })
                    })
                })
                response.on("error", (error: Error) => {
                    settle(() => {
                        reject(error)
                    })
                })
            })

            clientRequest.on("error", (error) => {
                settle(() => {
                    reject(error)
                })
            })

            for (const [key, value] of Object.entries(request.headers)) {
                clientRequest.setHeader(key, value)
            }
            if (request.body !== undefined) {
                clientRequest.write(Buffer.from(request.body))
            }
            clientRequest.end()
        })
    }
}

export class RequestRegistry {
    private readonly controllers = new Map<string, AbortController>()

    register(requestId: string): AbortSignal {
        this.cancel(requestId)
        const controller = new AbortController()
        this.controllers.set(requestId, controller)
        return controller.signal
    }

    cancel(requestId: string): void {
        const existing = this.controllers.get(requestId)
        if (existing !== undefined) {
            existing.abort()
            this.controllers.delete(requestId)
        }
    }

    release(requestId: string): void {
        this.controllers.delete(requestId)
    }
}
