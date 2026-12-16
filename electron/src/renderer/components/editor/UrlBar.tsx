import { useEffect, useRef } from "react"
import { Send } from "lucide-react"
import {
    HTTP_METHODS,
    isMcpRequest,
    type ApiRequest,
    type HttpMethod,
    type RequestGroup,
} from "@shared/models"
import { buildUrl, getUndefinedVariables, type Variables } from "@core/resolve"
import { useAppStore } from "../../store"

interface UrlBarProps {
    request: ApiRequest
    group: RequestGroup | null
    vars: Variables
    isSending: boolean
    onChange: (next: ApiRequest) => void
}

function hexToTint(hex: string | undefined): string | undefined {
    if (!hex) {
        return undefined
    }
    const clean = hex.replace("#", "")
    if (clean.length !== 6) {
        return undefined
    }
    const r = parseInt(clean.slice(0, 2), 16)
    const g = parseInt(clean.slice(2, 4), 16)
    const b = parseInt(clean.slice(4, 6), 16)
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
        return undefined
    }
    return `rgba(${r}, ${g}, ${b}, 0.12)`
}

export function UrlBar({ request, group, vars, isSending, onChange }: UrlBarProps) {
    const sendRequest = useAppStore((s) => s.sendRequest)
    const cancelSelected = useAppStore((s) => s.cancelSelected)
    const focusUrlTick = useAppStore((s) => s.focusUrlTick)
    const urlInputRef = useRef<HTMLInputElement | null>(null)
    const mcp = isMcpRequest(request)

    useEffect(() => {
        if (focusUrlTick > 0) {
            urlInputRef.current?.focus()
            urlInputRef.current?.select()
        }
    }, [focusUrlTick])

    const resolvedUrl = buildUrl(request.url, mcp ? [] : request.params, vars)
    const missing = getUndefinedVariables(request.url, vars)
    const tint = hexToTint(group?.color)

    return (
        <div>
            <div className="url-bar-wrap">
                <div className="url-bar" style={tint ? { backgroundColor: tint } : undefined}>
                    {mcp ? (
                        <span
                            className="method-badge method-MCP"
                            style={{ fontSize: 12, paddingLeft: 6 }}
                            title="MCP over Streamable HTTP. The transport is a POST; the session handshake is handled for you."
                        >
                            MCP
                        </span>
                    ) : (
                        <select
                            className={`url-method-select method-${request.method}`}
                            value={request.method}
                            onChange={(event) =>
                                onChange({ ...request, method: event.target.value as HttpMethod })
                            }
                            aria-label="HTTP method"
                        >
                            {HTTP_METHODS.map((method) => (
                                <option key={method} value={method}>
                                    {method}
                                </option>
                            ))}
                        </select>
                    )}

                    <input
                        ref={urlInputRef}
                        type="text"
                        className="url-input"
                        placeholder={mcp ? "http://localhost:8000/mcp" : "https://api.example.com/{{path}}"}
                        value={request.url}
                        onChange={(event) => onChange({ ...request, url: event.target.value })}
                        onKeyDown={(event) => {
                            if (event.key === "Enter" && !isSending && request.url.trim().length > 0) {
                                event.preventDefault()
                                void sendRequest(request)
                            }
                        }}
                        spellCheck={false}
                    />

                    {isSending ? (
                        <button
                            type="button"
                            className="btn"
                            onClick={cancelSelected}
                            title="Cancel (Cmd/Ctrl+.)"
                        >
                            Cancel
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="btn btn-primary"
                            style={{ borderRadius: "var(--radius-pill)", padding: "5px 14px" }}
                            disabled={request.url.trim().length === 0}
                            onClick={() => void sendRequest(request)}
                            title="Send (Cmd/Ctrl+Return)"
                        >
                            <Send size={13} />
                            <span>Send</span>
                        </button>
                    )}
                </div>
            </div>

            {missing.length > 0 ? (
                <div className="resolved-url-line is-warning">
                    Undefined: {missing.map((key) => `{{${key}}}`).join(", ")}, sent as typed. Define it in the collection&apos;s settings.
                </div>
            ) : resolvedUrl !== request.url && request.url.length > 0 ? (
                <div className="resolved-url-line is-preview" title={resolvedUrl}>
                    {resolvedUrl}
                </div>
            ) : null}
        </div>
    )
}
