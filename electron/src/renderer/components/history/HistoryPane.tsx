import { useEffect, useState } from "react"
import { Clock } from "lucide-react"
import { getHistoryDisplayName, type HistoryItem } from "@shared/models"
import { buildCurlCommand } from "@core/share"
import { useAppStore } from "../../store"
import { ConfirmDialog } from "../modals/ConfirmDialog"
import { HistoryRow } from "./HistoryRow"

interface MenuState {
    x: number
    y: number
    item: HistoryItem
}

export function HistoryPane() {
    const history = useAppStore((s) => s.history)
    const replayingIds = useAppStore((s) => s.replayingIds)
    const clearHistory = useAppStore((s) => s.clearHistory)
    const setInspectedHistory = useAppStore((s) => s.setInspectedHistory)
    const replayHistoryItem = useAppStore((s) => s.replayHistoryItem)

    const [filter, setFilter] = useState("")
    const [confirmingClear, setConfirmingClear] = useState(false)
    const [menu, setMenu] = useState<MenuState | null>(null)
    const [now, setNow] = useState(() => Date.now())

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30_000)
        return () => clearInterval(timer)
    }, [])

    useEffect(() => {
        if (!menu) {
            return
        }
        function closeMenu(): void {
            setMenu(null)
        }
        window.addEventListener("click", closeMenu)
        window.addEventListener("keydown", closeMenu)
        return () => {
            window.removeEventListener("click", closeMenu)
            window.removeEventListener("keydown", closeMenu)
        }
    }, [menu])

    const needle = filter.trim().toLowerCase()
    const visibleItems = needle.length === 0
        ? history
        : history.filter((item) => {
            const nameMatch = getHistoryDisplayName(item).toLowerCase().includes(needle)
            const urlMatch = item.url.toLowerCase().includes(needle)
            return nameMatch || urlMatch
        })

    return (
        <aside className="history-pane">
            <div className="history-header">
                <span style={{ fontWeight: 600 }}>History</span>
                {history.length > 0 && (
                    <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ color: "var(--text-secondary)", fontSize: 12 }}
                        onClick={() => setConfirmingClear(true)}
                    >
                        Clear
                    </button>
                )}
            </div>

            <div className="history-filter">
                <input
                    type="text"
                    className="input"
                    placeholder="Filter"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                />
            </div>

            {history.length === 0 ? (
                <div className="empty-state">
                    <Clock size={26} />
                    <div className="empty-state-title">No Requests Yet</div>
                    <div>Everything you send lands here.</div>
                </div>
            ) : (
                <div className="history-list">
                    {visibleItems.map((item) => (
                        <HistoryRow
                            key={item.id}
                            item={item}
                            isReplaying={replayingIds.includes(item.id)}
                            now={now}
                            onContextMenu={(x, y, target) => setMenu({ x, y, item: target })}
                        />
                    ))}
                </div>
            )}

            {menu !== null && (
                <div
                    className="context-menu"
                    style={{ left: menu.x, top: menu.y }}
                    onClick={(event) => event.stopPropagation()}
                >
                    <button
                        type="button"
                        className="context-menu-item"
                        onClick={() => {
                            setInspectedHistory(menu.item)
                            setMenu(null)
                        }}
                    >
                        View Request and Response
                    </button>
                    <button
                        type="button"
                        className="context-menu-item"
                        onClick={() => {
                            void replayHistoryItem(menu.item)
                            setMenu(null)
                        }}
                    >
                        Send Again
                    </button>
                    <div className="context-menu-sep" />
                    <button
                        type="button"
                        className="context-menu-item"
                        onClick={() => {
                            void navigator.clipboard.writeText(buildCurlCommand(menu.item.resolved))
                            setMenu(null)
                        }}
                    >
                        Copy as cURL
                    </button>
                    <button
                        type="button"
                        className="context-menu-item"
                        onClick={() => {
                            void navigator.clipboard.writeText(menu.item.url)
                            setMenu(null)
                        }}
                    >
                        Copy URL
                    </button>
                </div>
            )}

            {confirmingClear && (
                <ConfirmDialog
                    title="Clear all history?"
                    message={`The last ${history.length} sends, with their responses, are removed. This cannot be undone.`}
                    confirmLabel="Clear History"
                    onConfirm={() => {
                        clearHistory()
                        setConfirmingClear(false)
                    }}
                    onCancel={() => setConfirmingClear(false)}
                />
            )}
        </aside>
    )
}
