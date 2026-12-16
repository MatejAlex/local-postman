import { useEffect, useState } from "react"
import { Check, ClipboardCopy, RotateCw, Terminal } from "lucide-react"
import {
    getHistoryBadge,
    getHistoryDisplayName,
    newId,
    type HistoryItem,
} from "@shared/models"
import { buildCurlCommand, buildExchangeText } from "@core/share"
import { useAppStore, type ResponseEntry } from "../../store"
import { ResponsePane } from "../response/ResponsePane"
import { SentRequestView } from "./SentRequestView"

interface HistoryDetailModalProps {
    initialItem: HistoryItem
    onClose: () => void
}

export function HistoryDetailModal({ initialItem, onClose }: HistoryDetailModalProps) {
    const replayHistoryItem = useAppStore((s) => s.replayHistoryItem)
    const replayingIds = useAppStore((s) => s.replayingIds)

    const [item, setItem] = useState<HistoryItem>(initialItem)
    const [entry, setEntry] = useState<ResponseEntry>(() => ({
        id: newId("resp"),
        response: initialItem.response,
    }))
    const [pane, setPane] = useState<"response" | "request">("response")
    const [copiedLabel, setCopiedLabel] = useState<string | null>(null)

    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent): void {
            if (event.key === "Escape") {
                onClose()
            }
        }
        window.addEventListener("keydown", handleKeyDown)
        return () => window.removeEventListener("keydown", handleKeyDown)
    }, [onClose])

    function copyText(text: string, label: string): void {
        void navigator.clipboard.writeText(text)
        setCopiedLabel(label)
        setTimeout(() => setCopiedLabel(null), 1200)
    }

    const badge = getHistoryBadge(item)
    const isReplaying = replayingIds.includes(item.id)
    const formattedDate = new Date(item.timestamp).toLocaleString()

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div
                className="modal-card"
                style={{ width: 980, height: 700 }}
                onClick={(event) => event.stopPropagation()}
            >
                <div className="modal-header" style={{ alignItems: "flex-start" }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                            <span className={`method-badge method-${badge}`}>{badge}</span>
                            <span style={{ fontWeight: 600, fontSize: 15 }}>
                                {getHistoryDisplayName(item)}
                            </span>
                            <span style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                                {formattedDate}
                            </span>
                        </div>
                        <div
                            className="mono"
                            style={{
                                fontSize: 11.5,
                                color: "var(--text-secondary)",
                                wordBreak: "break-all",
                                userSelect: "text",
                            }}
                        >
                            {item.url}
                        </div>
                    </div>

                    <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                        <button
                            type="button"
                            className="btn"
                            title="Copy as cURL, exactly as sent"
                            onClick={() => copyText(buildCurlCommand(item.resolved), "curl")}
                        >
                            {copiedLabel === "curl" ? <Check size={13} /> : <Terminal size={13} />}
                            <span>{copiedLabel === "curl" ? "Copied" : "Copy as cURL"}</span>
                        </button>
                        <button
                            type="button"
                            className="btn"
                            title="Copy request and response as text"
                            onClick={() => copyText(buildExchangeText(item), "exchange")}
                        >
                            {copiedLabel === "exchange" ? <Check size={13} /> : <ClipboardCopy size={13} />}
                            <span>{copiedLabel === "exchange" ? "Copied" : "Copy Exchange"}</span>
                        </button>
                        <button
                            type="button"
                            className="btn"
                            disabled={isReplaying}
                            onClick={() => {
                                void replayHistoryItem(item, (replayed) => {
                                    setItem(replayed)
                                    setEntry({ id: newId("resp"), response: replayed.response })
                                    setPane("response")
                                })
                            }}
                        >
                            <RotateCw size={13} />
                            <span>Send Again</span>
                        </button>
                        <button type="button" className="btn btn-primary" onClick={onClose}>
                            Done
                        </button>
                    </div>
                </div>

                <div style={{ padding: "8px 18px", borderBottom: "1px solid var(--border)" }}>
                    <div className="segmented">
                        <button
                            type="button"
                            className={`segmented-btn${pane === "response" ? " is-active" : ""}`}
                            onClick={() => setPane("response")}
                        >
                            Response
                        </button>
                        <button
                            type="button"
                            className={`segmented-btn${pane === "request" ? " is-active" : ""}`}
                            onClick={() => setPane("request")}
                        >
                            Request
                        </button>
                    </div>
                </div>

                <div style={{ flex: 1, minHeight: 0 }}>
                    {pane === "response" ? (
                        <ResponsePane entry={entry} isSending={isReplaying} />
                    ) : (
                        <SentRequestView item={item} />
                    )}
                </div>
            </div>
        </div>
    )
}
