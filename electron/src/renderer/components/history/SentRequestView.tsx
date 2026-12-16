import { type HistoryItem } from "@shared/models"
import { prettyJson } from "@core/formatting"
import { HeadersTable } from "../response/HeadersTable"

interface SentRequestViewProps {
    item: HistoryItem
}

export function SentRequestView({ item }: SentRequestViewProps) {
    const request = item.resolved
    const headerCount = Object.keys(request.headers).length
    const sentBody = request.body ?? ""

    return (
        <div style={{ padding: 18, overflowY: "auto", height: "100%", display: "flex", flexDirection: "column", gap: 18 }}>
            <div>
                <div className="form-section-title">URL</div>
                <div className="mono" style={{ fontSize: 12, wordBreak: "break-all", userSelect: "text" }}>
                    {request.url}
                </div>
            </div>

            {request.mcp !== undefined && (
                <div>
                    <div className="form-section-title">MCP Call</div>
                    <pre
                        className="mono"
                        style={{
                            margin: 0,
                            fontSize: 12,
                            whiteSpace: "pre-wrap",
                            userSelect: "text",
                            background: "var(--bg-secondary)",
                            padding: 12,
                            borderRadius: "var(--radius-md)",
                        }}
                    >
                        {prettyJson(JSON.stringify({ method: request.mcp.method, params: request.mcp.params }))}
                    </pre>
                </div>
            )}

            <div>
                <div className="form-section-title">Headers ({headerCount})</div>
                {headerCount === 0 ? (
                    <div style={{ color: "var(--text-secondary)" }}>No headers sent.</div>
                ) : (
                    <HeadersTable headers={request.headers} scrolls={false} />
                )}
            </div>

            {request.mcp === undefined && (
                <div>
                    <div className="form-section-title">Body</div>
                    <pre
                        className="mono"
                        style={{
                            margin: 0,
                            fontSize: 12,
                            whiteSpace: "pre-wrap",
                            userSelect: "text",
                            background: "var(--bg-secondary)",
                            padding: 12,
                            borderRadius: "var(--radius-md)",
                        }}
                    >
                        {sentBody.trim().length === 0 ? "(no body)" : prettyJson(sentBody)}
                    </pre>
                </div>
            )}
        </div>
    )
}
