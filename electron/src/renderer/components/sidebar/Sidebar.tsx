import { useEffect, useState } from "react"
import { AlertTriangle, FolderPlus } from "lucide-react"
import { type ApiRequest, type RequestGroup } from "@shared/models"
import { useAppStore } from "../../store"
import { CollectionRow } from "./CollectionRow"
import { RequestRow } from "./RequestRow"

type ContextMenuState =
    | { kind: "group"; x: number; y: number; group: RequestGroup }
    | { kind: "request"; x: number; y: number; request: ApiRequest }
    | null

type DragState =
    | { kind: "group"; fromIndex: number }
    | { kind: "request"; groupId: string; fromIndex: number }
    | null

export function Sidebar() {
    const groups = useAppStore((s) => s.groups)
    const loadProblems = useAppStore((s) => s.loadProblems)
    const selection = useAppStore((s) => s.selection)
    const sendingIds = useAppStore((s) => s.sendingIds)
    const collapsedGroups = useAppStore((s) => s.collapsedGroups)
    const toggleGroupCollapsed = useAppStore((s) => s.toggleGroupCollapsed)
    const addGroup = useAppStore((s) => s.addGroup)
    const addRequest = useAppStore((s) => s.addRequest)
    const sendRequest = useAppStore((s) => s.sendRequest)
    const selectRequest = useAppStore((s) => s.selectRequest)
    const setRenamingRequestId = useAppStore((s) => s.setRenamingRequestId)
    const setRenamingCollectionId = useAppStore((s) => s.setRenamingCollectionId)
    const setEditingCollectionId = useAppStore((s) => s.setEditingCollectionId)
    const setPendingDeleteGroupId = useAppStore((s) => s.setPendingDeleteGroupId)
    const duplicateRequestById = useAppStore((s) => s.duplicateRequestById)
    const deleteRequestById = useAppStore((s) => s.deleteRequestById)
    const moveGroupByOffset = useAppStore((s) => s.moveGroupByOffset)
    const moveGroupToIndex = useAppStore((s) => s.moveGroupToIndex)
    const moveRequestInGroup = useAppStore((s) => s.moveRequestInGroup)

    const [menu, setMenu] = useState<ContextMenuState>(null)
    const [drag, setDrag] = useState<DragState>(null)
    const [dragOverGroup, setDragOverGroup] = useState<number | null>(null)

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

    return (
        <aside className="sidebar">
            <div className="sidebar-list">
                {loadProblems.length > 0 && (
                    <div className="load-problems">
                        {loadProblems.map((problem, index) => (
                            <div key={index} style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
                                <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                                <span>{problem}</span>
                            </div>
                        ))}
                    </div>
                )}

                {groups.length === 0 ? (
                    <div className="empty-state">
                        <div className="empty-state-title">No Collections</div>
                        <div>Create one to start adding requests.</div>
                    </div>
                ) : (
                    groups.map((group, groupIndex) => {
                        const isExpanded = !collapsedGroups.includes(group.id)
                        return (
                            <div
                                key={group.id}
                                className={`collection-block${dragOverGroup === groupIndex ? " is-drag-over" : ""}`}
                                draggable
                                onDragStart={(event) => {
                                    event.dataTransfer.effectAllowed = "move"
                                    setDrag({ kind: "group", fromIndex: groupIndex })
                                }}
                                onDragEnd={() => {
                                    setDrag(null)
                                    setDragOverGroup(null)
                                }}
                                onDragOver={(event) => {
                                    if (drag?.kind !== "group") {
                                        return
                                    }
                                    event.preventDefault()
                                    setDragOverGroup(groupIndex)
                                }}
                                onDragLeave={() => {
                                    if (dragOverGroup === groupIndex) {
                                        setDragOverGroup(null)
                                    }
                                }}
                                onDrop={(event) => {
                                    if (drag?.kind !== "group") {
                                        return
                                    }
                                    event.preventDefault()
                                    moveGroupToIndex(drag.fromIndex, groupIndex)
                                    setDrag(null)
                                    setDragOverGroup(null)
                                }}
                            >
                                <CollectionRow
                                    group={group}
                                    isExpanded={isExpanded}
                                    onToggleExpand={() => toggleGroupCollapsed(group.id)}
                                    onContextMenu={(x, y, g) => setMenu({ kind: "group", x, y, group: g })}
                                />
                                {isExpanded && (
                                    <div>
                                        {group.requests.map((request, reqIndex) => (
                                            <RequestRow
                                                key={request.id}
                                                request={request}
                                                groupId={group.id}
                                                index={reqIndex}
                                                isSelected={selection === request.id}
                                                isSending={sendingIds.includes(request.id)}
                                                onContextMenu={(x, y, r) => setMenu({ kind: "request", x, y, request: r })}
                                                onDragStartRequest={(gId, idx) =>
                                                    setDrag({ kind: "request", groupId: gId, fromIndex: idx })
                                                }
                                                onDropRequest={(gId, toIndex) => {
                                                    if (drag?.kind === "request" && drag.groupId === gId) {
                                                        moveRequestInGroup(gId, drag.fromIndex, toIndex)
                                                    }
                                                    setDrag(null)
                                                }}
                                                canAcceptDrop={drag?.kind === "request" && drag.groupId === group.id}
                                            />
                                        ))}
                                        {group.requests.length === 0 && (
                                            <div className="empty-collection-row">
                                                <button
                                                    type="button"
                                                    className="link-btn"
                                                    onClick={() => addRequest(group.id, "http")}
                                                >
                                                    Add request
                                                </button>
                                                <button
                                                    type="button"
                                                    className="link-btn"
                                                    onClick={() => addRequest(group.id, "mcp")}
                                                >
                                                    Add MCP request
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )
                    })
                )}
            </div>

            <div className="sidebar-footer">
                <button type="button" className="btn" onClick={addGroup} title="New collection (Shift+Cmd/Ctrl+N)">
                    <FolderPlus size={14} />
                    <span>New Collection</span>
                </button>
            </div>

            {menu !== null && (
                <div
                    className="context-menu"
                    style={{ left: menu.x, top: menu.y }}
                    onClick={(event) => event.stopPropagation()}
                >
                    {menu.kind === "request" ? (
                        <>
                            <button
                                type="button"
                                className="context-menu-item"
                                onClick={() => {
                                    selectRequest(menu.request.id)
                                    void sendRequest(menu.request)
                                    setMenu(null)
                                }}
                            >
                                Send
                            </button>
                            <button
                                type="button"
                                className="context-menu-item"
                                onClick={() => {
                                    setRenamingRequestId(menu.request.id)
                                    setMenu(null)
                                }}
                            >
                                Rename
                            </button>
                            <button
                                type="button"
                                className="context-menu-item"
                                onClick={() => {
                                    duplicateRequestById(menu.request.id)
                                    setMenu(null)
                                }}
                            >
                                Duplicate
                            </button>
                            <div className="context-menu-sep" />
                            <button
                                type="button"
                                className="context-menu-item is-danger"
                                onClick={() => {
                                    deleteRequestById(menu.request.id)
                                    setMenu(null)
                                }}
                            >
                                Delete
                            </button>
                        </>
                    ) : (
                        <>
                            <button
                                type="button"
                                className="context-menu-item"
                                onClick={() => {
                                    addRequest(menu.group.id, "http")
                                    setMenu(null)
                                }}
                            >
                                New Request
                            </button>
                            <button
                                type="button"
                                className="context-menu-item"
                                onClick={() => {
                                    addRequest(menu.group.id, "mcp")
                                    setMenu(null)
                                }}
                            >
                                New MCP Request
                            </button>
                            <div className="context-menu-sep" />
                            <button
                                type="button"
                                className="context-menu-item"
                                onClick={() => {
                                    setRenamingCollectionId(menu.group.id)
                                    setMenu(null)
                                }}
                            >
                                Rename
                            </button>
                            <button
                                type="button"
                                className="context-menu-item"
                                onClick={() => {
                                    setEditingCollectionId(menu.group.id)
                                    setMenu(null)
                                }}
                            >
                                Settings...
                            </button>
                            <div className="context-menu-sep" />
                            <button
                                type="button"
                                className="context-menu-item"
                                disabled={groups[0]?.id === menu.group.id}
                                onClick={() => {
                                    moveGroupByOffset(menu.group.id, -1)
                                    setMenu(null)
                                }}
                            >
                                Move Up
                            </button>
                            <button
                                type="button"
                                className="context-menu-item"
                                disabled={groups[groups.length - 1]?.id === menu.group.id}
                                onClick={() => {
                                    moveGroupByOffset(menu.group.id, 1)
                                    setMenu(null)
                                }}
                            >
                                Move Down
                            </button>
                            <div className="context-menu-sep" />
                            <button
                                type="button"
                                className="context-menu-item is-danger"
                                onClick={() => {
                                    setPendingDeleteGroupId(menu.group.id)
                                    setMenu(null)
                                }}
                            >
                                Delete Collection...
                            </button>
                        </>
                    )}
                </div>
            )}
        </aside>
    )
}
