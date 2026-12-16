import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, ArrowDownLeft, OctagonX, StopCircle } from "lucide-react"
import { isBareFailure, isCancelledResponse, type ApiResponse } from "@shared/models"
import {
    breakingEscapedNewlines,
    isHtmlBody,
    isJsonBody,
    isXmlBody,
    prettyBody,
} from "@core/formatting"
import { type ResponseEntry } from "../../store"
import { CodeEditor, type CodeLanguage } from "../common/CodeEditor"
import { countHeaderMatches, HeadersTable } from "./HeadersTable"
import { HtmlPreview } from "./HtmlPreview"
import { ResponseStatusBar, type ResponseTab } from "./ResponseStatusBar"

interface ResponsePaneProps {
    entry: ResponseEntry | undefined
    isSending: boolean
    isMaximized?: boolean
    onToggleMaximize?: () => void
}

function SendingOverlay() {
    const [visible, setVisible] = useState(false)

    useEffect(() => {
        const timer = setTimeout(() => setVisible(true), 150)
        return () => clearTimeout(timer)
    }, [])

    if (!visible) {
        return null
    }
    return (
        <div className="sending-overlay">
            <div className="sending-pill">
                <span className="spinner" />
                <span>Sending...</span>
            </div>
        </div>
    )
}

function LoadedResponse({
    response,
    isMaximized,
    onToggleMaximize,
}: {
    response: ApiResponse
    isMaximized: boolean
    onToggleMaximize?: () => void
}) {
    const htmlBody = isHtmlBody(response.contentType, response.body)
    const xmlBody = isXmlBody(response.contentType, response.body)
    const jsonBody = response.contentType.toLowerCase().includes("json") || isJsonBody(response.body)

    const tabs: ResponseTab[] = htmlBody
        ? ["preview", "pretty", "raw", "headers"]
        : ["pretty", "raw", "headers"]

    const [tab, setTab] = useState<ResponseTab>(htmlBody ? "preview" : "pretty")
    const [wrapLines, setWrapLines] = useState(true)
    const [searchQuery, setSearchQuery] = useState("")
    const [activeMatch, setActiveMatch] = useState(0)
    const [codeMatchCount, setCodeMatchCount] = useState(0)

    const language: CodeLanguage = htmlBody
        ? "html"
        : xmlBody
            ? "xml"
            : jsonBody
                ? "json"
                : "plain"

    const formattedPretty = useMemo(() => {
        const pretty = prettyBody(response.body, response.contentType)
        if (language === "json") {
            return breakingEscapedNewlines(pretty)
        }
        return pretty
    }, [response.body, response.contentType, language])

    const matchCount = tab === "preview"
        ? 0
        : tab === "headers"
            ? countHeaderMatches(response.headers, searchQuery)
            : codeMatchCount

    function handleSearchChange(next: string): void {
        setSearchQuery(next)
        setActiveMatch(0)
    }

    function handleTabSelect(next: ResponseTab): void {
        setTab(next)
        setActiveMatch(0)
    }

    function handleStepMatch(delta: number): void {
        if (matchCount <= 0) {
            return
        }
        setActiveMatch((prev) => (prev + delta + matchCount) % matchCount)
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
            {response.error !== undefined && (
                <div className="error-banner">
                    <AlertTriangle size={15} style={{ color: "var(--color-red)", flexShrink: 0, marginTop: 1 }} />
                    <div>
                        <div className="error-banner-text">{response.error}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                            The server&apos;s own response is below.
                        </div>
                    </div>
                </div>
            )}

            <ResponseStatusBar
                response={response}
                tabs={tabs}
                activeTab={tab}
                onSelectTab={handleTabSelect}
                wrapLines={wrapLines}
                onToggleWrap={() => setWrapLines((prev) => !prev)}
                searchQuery={searchQuery}
                onSearchChange={handleSearchChange}
                matchCount={matchCount}
                activeMatch={activeMatch}
                onStepMatch={handleStepMatch}
                isMaximized={isMaximized}
                onToggleMaximize={onToggleMaximize}
            />

            <div className="response-body-area">
                {tab === "preview" && <HtmlPreview html={response.body} />}
                {tab === "pretty" && (
                    <CodeEditor
                        value={formattedPretty.length === 0 ? "(empty body)" : formattedPretty}
                        language={language}
                        readOnly
                        wrapLines={wrapLines}
                        searchQuery={searchQuery}
                        activeMatch={activeMatch}
                        onMatchCount={setCodeMatchCount}
                    />
                )}
                {tab === "raw" && (
                    <CodeEditor
                        value={response.body.length === 0 ? "(empty body)" : response.body}
                        language="plain"
                        readOnly
                        wrapLines={wrapLines}
                        searchQuery={searchQuery}
                        activeMatch={activeMatch}
                        onMatchCount={setCodeMatchCount}
                    />
                )}
                {tab === "headers" && (
                    <HeadersTable
                        headers={response.headers}
                        searchQuery={searchQuery}
                        activeMatch={activeMatch}
                    />
                )}
            </div>
        </div>
    )
}

export function ResponsePane({
    entry,
    isSending,
    isMaximized = false,
    onToggleMaximize,
}: ResponsePaneProps) {
    function renderContent() {
        if (!entry) {
            if (isSending) {
                return null
            }
            return (
                <div className="empty-state">
                    <ArrowDownLeft size={28} />
                    <div className="empty-state-title">No Response Yet</div>
                    <div>Send the request with Cmd/Ctrl+Return to see what comes back.</div>
                </div>
            )
        }

        if (isCancelledResponse(entry.response)) {
            return (
                <div className="empty-state">
                    <StopCircle size={28} />
                    <div className="empty-state-title">Cancelled</div>
                    <div>Send the request again with Cmd/Ctrl+Return.</div>
                </div>
            )
        }

        if (isBareFailure(entry.response)) {
            return (
                <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--color-red)", fontWeight: 600, fontSize: 15 }}>
                        <OctagonX size={18} />
                        <span>Request failed</span>
                    </div>
                    <div className="mono" style={{ color: "var(--color-red)", userSelect: "text" }}>
                        {entry.response.error ?? "Request failed"}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                        Nothing came back: no status, no headers, no body.
                    </div>
                </div>
            )
        }

        return (
            <LoadedResponse
                key={entry.id}
                response={entry.response}
                isMaximized={isMaximized}
                onToggleMaximize={onToggleMaximize}
            />
        )
    }

    return (
        <div className="response-pane">
            <div className={`response-pane-inner${isSending ? " is-dimmed" : ""}`}>
                {renderContent()}
            </div>
            {isSending && <SendingOverlay />}
        </div>
    )
}
