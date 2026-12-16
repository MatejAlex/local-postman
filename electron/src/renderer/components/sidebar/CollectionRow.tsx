import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { ChevronRight, Plus, Settings } from "lucide-react"
import {
    getActiveVariableCount,
    getGroupAuth,
    isGroupConfigured,
    type RequestGroup,
} from "@shared/models"
import { useAppStore } from "../../store"

interface CollectionRowProps {
    group: RequestGroup
    isExpanded: boolean
    onToggleExpand: () => void
    onContextMenu: (x: number, y: number, group: RequestGroup) => void
}

function getSettingsHint(group: RequestGroup): string {
    const parts: string[] = []
    if (getGroupAuth(group).mode === "basic") {
        parts.push("Basic auth")
    }
    const count = getActiveVariableCount(group)
    if (count > 0) {
        parts.push(`${count} variable${count === 1 ? "" : "s"}`)
    }
    if (parts.length === 0) {
        return "Collection settings"
    }
    return `Collection settings: ${parts.join(", ")}`
}

export function CollectionRow({
    group,
    isExpanded,
    onToggleExpand,
    onContextMenu,
}: CollectionRowProps) {
    const addRequest = useAppStore((s) => s.addRequest)
    const setEditingCollectionId = useAppStore((s) => s.setEditingCollectionId)
    const renamingCollectionId = useAppStore((s) => s.renamingCollectionId)
    const setRenamingCollectionId = useAppStore((s) => s.setRenamingCollectionId)
    const renameGroup = useAppStore((s) => s.renameGroup)

    const isRenaming = renamingCollectionId === group.id
    const [hovering, setHovering] = useState(false)
    const [draftName, setDraftName] = useState(group.name)
    const inputRef = useRef<HTMLInputElement | null>(null)
    const configured = isGroupConfigured(group)

    useEffect(() => {
        if (isRenaming) {
            setDraftName(group.name)
            requestAnimationFrame(() => {
                inputRef.current?.focus()
                inputRef.current?.select()
            })
        }
    }, [isRenaming, group.name])

    function commitRename(): void {
        setRenamingCollectionId(null)
        renameGroup(group.id, draftName)
    }

    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
        if (event.key === "Enter") {
            event.preventDefault()
            commitRename()
        } else if (event.key === "Escape") {
            event.preventDefault()
            setRenamingCollectionId(null)
        }
    }

    return (
        <div
            className="collection-header"
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
            onDoubleClick={() => {
                if (!isRenaming) {
                    onToggleExpand()
                }
            }}
            onContextMenu={(event) => {
                event.preventDefault()
                onContextMenu(event.clientX, event.clientY, group)
            }}
        >
            <span
                className="collection-dot"
                style={{ backgroundColor: group.color ?? "transparent" }}
            />
            {isRenaming ? (
                <input
                    ref={inputRef}
                    className="inline-rename-input"
                    value={draftName}
                    onChange={(event) => setDraftName(event.target.value)}
                    onBlur={commitRename}
                    onKeyDown={handleKeyDown}
                    onClick={(event) => event.stopPropagation()}
                />
            ) : (
                <span className="collection-name">{group.name}</span>
            )}

            <div className="collection-actions" onClick={(event) => event.stopPropagation()}>
                {hovering && !isRenaming && (
                    <>
                        <button
                            type="button"
                            className="btn-icon"
                            title="Add request"
                            onClick={() => addRequest(group.id, "http")}
                        >
                            <Plus size={13} />
                        </button>
                        <button
                            type="button"
                            className="btn-icon"
                            title="Add MCP request"
                            onClick={() => addRequest(group.id, "mcp")}
                            style={{ fontWeight: 800, fontSize: 11 }}
                        >
                            M
                        </button>
                    </>
                )}

                {(hovering || configured) && (
                    <button
                        type="button"
                        className="btn-icon"
                        title={getSettingsHint(group)}
                        onClick={() => setEditingCollectionId(group.id)}
                        style={{ color: configured ? "var(--accent)" : undefined }}
                    >
                        <Settings size={13} />
                    </button>
                )}

                <span className="collection-count">{group.requests.length}</span>

                <button
                    type="button"
                    className="btn-icon"
                    title={isExpanded ? "Collapse" : "Expand"}
                    onClick={onToggleExpand}
                    style={{ opacity: hovering || !isExpanded ? 1 : 0 }}
                >
                    <ChevronRight
                        size={13}
                        style={{
                            transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
                            transition: "transform 0.15s",
                        }}
                    />
                </button>
            </div>
        </div>
    )
}
