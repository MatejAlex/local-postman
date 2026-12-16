import { useEffect, useState } from "react"
import {
    getGroupAuth,
    getRequestAuth,
    getRequestMcp,
    isActiveKeyValue,
    isMcpRequest,
    type ApiRequest,
    type RequestGroup,
} from "@shared/models"
import { getRequestVariables } from "@core/resolve"
import { useAppStore } from "../../store"
import { KeyValueEditor } from "../common/KeyValueEditor"
import { AuthPanel } from "./AuthPanel"
import { BodyPanel } from "./BodyPanel"
import { McpPanel } from "./McpPanel"
import { UrlBar } from "./UrlBar"

type EditorTab = "mcp" | "params" | "auth" | "headers" | "body"

const HTTP_TABS: EditorTab[] = ["params", "auth", "headers", "body"]
const MCP_TABS: EditorTab[] = ["mcp", "auth", "headers"]

interface RequestEditorProps {
    request: ApiRequest
    group: RequestGroup | null
}

export function RequestEditor({ request, group }: RequestEditorProps) {
    const updateRequest = useAppStore((s) => s.updateRequest)
    const sendingIds = useAppStore((s) => s.sendingIds)
    const isSending = sendingIds.includes(request.id)

    const mcp = isMcpRequest(request)
    const tabs = mcp ? MCP_TABS : HTTP_TABS
    const [tab, setTab] = useState<EditorTab>(tabs[0])

    useEffect(() => {
        setTab(mcp ? "mcp" : "params")
    }, [request.id, mcp])

    const activeTab = tabs.includes(tab) ? tab : tabs[0]
    const vars = getRequestVariables(group)
    const groupAuth = group ? getGroupAuth(group) : null
    const requestAuth = getRequestAuth(request)

    function getTabLabel(item: EditorTab): string {
        if (item === "mcp") {
            return "MCP"
        }
        if (item === "params") {
            const count = request.params.filter(isActiveKeyValue).length
            return count > 0 ? `Params ${count}` : "Params"
        }
        if (item === "headers") {
            const count = request.headers.filter(isActiveKeyValue).length
            return count > 0 ? `Headers ${count}` : "Headers"
        }
        if (item === "body") {
            return request.bodyType === "none" ? "Body" : "Body ●"
        }
        const active = requestAuth.mode === "basic"
            || (requestAuth.mode === "inherit" && groupAuth?.mode === "basic")
        return active ? "Auth ●" : "Auth"
    }

    return (
        <div className="editor-pane">
            <input
                type="text"
                className="request-title-input"
                placeholder="Request name"
                value={request.name}
                onChange={(event) => updateRequest({ ...request, name: event.target.value })}
            />

            <UrlBar
                request={request}
                group={group}
                vars={vars}
                isSending={isSending}
                onChange={updateRequest}
            />

            <div className="editor-tabs-bar">
                <div className="segmented">
                    {tabs.map((item) => (
                        <button
                            key={item}
                            type="button"
                            className={`segmented-btn${activeTab === item ? " is-active" : ""}`}
                            onClick={() => setTab(item)}
                        >
                            {getTabLabel(item)}
                        </button>
                    ))}
                </div>
            </div>

            <div className="editor-tab-content">
                {activeTab === "mcp" && (
                    <McpPanel
                        config={getRequestMcp(request)}
                        onChange={(mcpConfig) => updateRequest({ ...request, mcp: mcpConfig })}
                    />
                )}
                {activeTab === "params" && (
                    <div className="editor-section-pad">
                        <KeyValueEditor
                            rows={request.params}
                            onChange={(params) => updateRequest({ ...request, params })}
                        />
                    </div>
                )}
                {activeTab === "headers" && (
                    <div className="editor-section-pad">
                        <KeyValueEditor
                            rows={request.headers}
                            keyPlaceholder="Header"
                            onChange={(headers) => updateRequest({ ...request, headers })}
                        />
                    </div>
                )}
                {activeTab === "auth" && (
                    <AuthPanel
                        auth={requestAuth}
                        collectionAuth={groupAuth}
                        vars={vars}
                        onChange={(auth) => updateRequest({ ...request, auth })}
                    />
                )}
                {activeTab === "body" && (
                    <BodyPanel request={request} onChange={updateRequest} />
                )}
            </div>
        </div>
    )
}
