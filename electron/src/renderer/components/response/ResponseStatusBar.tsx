import { useState, type KeyboardEvent } from "react"
import { Check, Clock, Copy, FileText, Maximize2, Minimize2, WrapText } from "lucide-react"
import { type ApiResponse } from "@shared/models"
import { formatSize, formatTime, getStatusClass } from "@core/formatting"

export type ResponseTab = "preview" | "pretty" | "raw" | "headers"

interface ResponseStatusBarProps {
    response: ApiResponse
    tabs: ResponseTab[]
    activeTab: ResponseTab
    onSelectTab: (tab: ResponseTab) => void
    wrapLines: boolean
    onToggleWrap: () => void
    searchQuery: string
    onSearchChange: (query: string) => void
    matchCount: number
    activeMatch: number
    onStepMatch: (delta: number) => void
    isMaximized: boolean
    onToggleMaximize?: () => void
}

function getTabLabel(tab: ResponseTab, headerCount: number): string {
    if (tab === "headers") {
        return `Headers ${headerCount}`
    }
    if (tab === "preview") {
        return "Preview"
    }
    if (tab === "pretty") {
        return "Pretty"
    }
    return "Raw"
}

export function ResponseStatusBar({
    response,
    tabs,
    activeTab,
    onSelectTab,
    wrapLines,
    onToggleWrap,
    searchQuery,
    onSearchChange,
    matchCount,
    activeMatch,
    onStepMatch,
    isMaximized,
    onToggleMaximize,
}: ResponseStatusBarProps) {
    const [copied, setCopied] = useState(false)
    const statusClass = getStatusClass(response.status)
    const statusLabel = `${response.status} ${response.statusText}`.trim()
    const headerCount = Object.keys(response.headers).length

    function handleCopyBody(): void {
        void navigator.clipboard.writeText(response.body)
        setCopied(true)
        setTimeout(() => setCopied(false), 1200)
    }

    function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
        if (event.key === "Enter") {
            event.preventDefault()
            onStepMatch(event.shiftKey ? -1 : 1)
        } else if (event.key === "Escape") {
            event.preventDefault()
            onSearchChange("")
        }
    }

    return (
        <div className="response-statusbar">
            <div className="response-metrics">
                <span className={`status-pill status-${statusClass}`}>{statusLabel}</span>
                <span className="metric-item">
                    <Clock size={12} />
                    <span>{formatTime(response.timeMs)}</span>
                </span>
                <span className="metric-item">
                    <FileText size={12} />
                    <span>{formatSize(response.sizeBytes)}</span>
                </span>
            </div>

            <div className="response-controls">
                <div className="response-search-wrap">
                    {searchQuery.length > 0 && activeTab !== "preview" && (
                        <span style={{ fontSize: 11, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                            {matchCount === 0 ? "0" : `${activeMatch + 1}/${matchCount}`}
                        </span>
                    )}
                    <input
                        type="text"
                        className="input response-search-input"
                        placeholder="Search"
                        value={searchQuery}
                        disabled={activeTab === "preview"}
                        onChange={(event) => onSearchChange(event.target.value)}
                        onKeyDown={handleSearchKeyDown}
                    />
                </div>

                <div className="segmented">
                    {tabs.map((tab) => (
                        <button
                            key={tab}
                            type="button"
                            className={`segmented-btn${activeTab === tab ? " is-active" : ""}`}
                            onClick={() => onSelectTab(tab)}
                        >
                            {getTabLabel(tab, headerCount)}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    className={`btn-icon${wrapLines ? " is-active" : ""}`}
                    onClick={onToggleWrap}
                    disabled={activeTab === "preview" || activeTab === "headers"}
                    title={wrapLines ? "Don't wrap lines" : "Wrap lines"}
                >
                    <WrapText size={14} />
                </button>

                <button
                    type="button"
                    className="btn-icon"
                    onClick={handleCopyBody}
                    title="Copy body"
                >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>

                {onToggleMaximize && (
                    <button
                        type="button"
                        className="btn-icon"
                        onClick={onToggleMaximize}
                        title={
                            isMaximized
                                ? "Restore the editor (Shift+Cmd/Ctrl+Return)"
                                : "Give the response the whole pane (Shift+Cmd/Ctrl+Return)"
                        }
                    >
                        {isMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                    </button>
                )}
            </div>
        </div>
    )
}
