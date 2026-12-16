import { useEffect, useState } from "react"
import { AlertTriangle } from "lucide-react"
import { type ApiRequest, type BodyType } from "@shared/models"
import { prettyJson } from "@core/formatting"
import { CodeEditor } from "../common/CodeEditor"

interface BodyPanelProps {
    request: ApiRequest
    onChange: (next: ApiRequest) => void
}

const BODY_TYPES: { id: BodyType; label: string }[] = [
    { id: "none", label: "None" },
    { id: "json", label: "JSON" },
    { id: "raw", label: "Raw" },
]

export function BodyPanel({ request, onChange }: BodyPanelProps) {
    const [invalidJson, setInvalidJson] = useState(false)

    useEffect(() => {
        if (request.bodyType !== "json" || request.body.trim().length === 0) {
            setInvalidJson(false)
            return
        }
        const timer = setTimeout(() => {
            try {
                JSON.parse(request.body)
                setInvalidJson(false)
            } catch {
                setInvalidJson(true)
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [request.body, request.bodyType])

    return (
        <div className="body-panel">
            <div className="body-toolbar">
                <div className="segmented">
                    {BODY_TYPES.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            className={`segmented-btn${request.bodyType === item.id ? " is-active" : ""}`}
                            onClick={() => onChange({ ...request, bodyType: item.id })}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                {request.bodyType === "json" && (
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        {invalidJson && (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "var(--color-orange)", fontSize: 12 }}>
                                <AlertTriangle size={13} />
                                <span>Not valid JSON</span>
                            </span>
                        )}
                        <button
                            type="button"
                            className="btn"
                            onClick={() => onChange({ ...request, body: prettyJson(request.body) })}
                        >
                            Beautify
                        </button>
                    </div>
                )}
            </div>

            {request.bodyType === "none" ? (
                <div style={{ padding: "0 18px", color: "var(--text-secondary)" }}>
                    This request has no body.
                </div>
            ) : (
                <>
                    {(request.method === "GET" || request.method === "HEAD") && (
                        <div style={{ padding: "0 18px 8px", color: "var(--color-orange)", fontSize: 12 }}>
                            {request.method} requests are sent without a body.
                        </div>
                    )}
                    <div className="body-editor-wrap">
                        <CodeEditor
                            value={request.body}
                            language={request.bodyType === "json" ? "json" : "plain"}
                            onChange={(nextBody) => onChange({ ...request, body: nextBody })}
                        />
                    </div>
                </>
            )}
        </div>
    )
}
