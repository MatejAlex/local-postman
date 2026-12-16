import { useState } from "react"
import { RotateCw, Search } from "lucide-react"
import {
    getHistoryBadge,
    getHistoryDisplayName,
    type HistoryItem,
} from "@shared/models"
import { formatTime, getStatusClass } from "@core/formatting"
import { useAppStore } from "../../store"

interface HistoryRowProps {
    item: HistoryItem
    isReplaying: boolean
    now: number
    onContextMenu: (x: number, y: number, item: HistoryItem) => void
}

function formatRelativeTime(timestampMs: number, nowMs: number): string {
    const diffSec = Math.floor((nowMs - timestampMs) / 1000)
    if (diffSec < 60) {
        return "just now"
    }
    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) {
        return `${diffMin}m ago`
    }
    const diffHours = Math.floor(diffMin / 60)
    if (diffHours < 24) {
        return `${diffHours}h ago`
    }
    const diffDays = Math.floor(diffHours / 24)
    return `${diffDays}d ago`
}

export function HistoryRow({ item, isReplaying, now, onContextMenu }: HistoryRowProps) {
    const setInspectedHistory = useAppStore((s) => s.setInspectedHistory)
    const replayHistoryItem = useAppStore((s) => s.replayHistoryItem)
    const [hovering, setHovering] = useState(false)

    const badge = getHistoryBadge(item)
    const displayName = getHistoryDisplayName(item)
    const isUnnamed = (item.name ?? "").trim().length === 0
    const isBareError = item.response.error !== undefined && item.response.status === 0
    const statusClass = getStatusClass(item.response.status)

    return (
        <div
            className="history-row"
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
            onDoubleClick={() => setInspectedHistory(item)}
            onContextMenu={(event) => {
                event.preventDefault()
                onContextMenu(event.clientX, event.clientY, item)
            }}
        >
            <div className="history-row-top">
                <span className={`method-badge method-${badge}`} style={{ width: 38 }}>
                    {badge}
                </span>

                {isBareError ? (
                    <span style={{ fontSize: 11, fontWeight: 700, color: "var(--color-red)" }}>ERR</span>
                ) : (
                    <span
                        className={item.response.error ? "" : `status-${statusClass}`}
                        style={{
                            fontSize: 11,
                            fontWeight: 600,
                            fontVariantNumeric: "tabular-nums",
                            background: "transparent",
                            color: item.response.error ? "var(--color-red)" : undefined,
                        }}
                    >
                        {item.response.status}
                    </span>
                )}

                <span style={{ fontSize: 11, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                    {formatTime(item.response.timeMs)}
                </span>

                <div style={{ flex: 1 }} />

                {isReplaying ? (
                    <span className="spinner" />
                ) : hovering ? (
                    <div style={{ display: "flex", gap: 2 }}>
                        <button
                            type="button"
                            className="btn-icon"
                            title="View request and response"
                            onClick={() => setInspectedHistory(item)}
                        >
                            <Search size={12} />
                        </button>
                        <button
                            type="button"
                            className="btn-icon"
                            title="Send again"
                            onClick={() => void replayHistoryItem(item)}
                        >
                            <RotateCw size={12} />
                        </button>
                    </div>
                ) : (
                    <span style={{ fontSize: 11, color: "var(--text-tertiary)" }}>
                        {formatRelativeTime(item.timestamp, now)}
                    </span>
                )}
            </div>

            <div className={`history-row-name${isUnnamed ? " is-unnamed" : ""}`}>
                {displayName}
            </div>
            <div className="history-row-url" title={item.url}>
                {item.url}
            </div>
        </div>
    )
}
