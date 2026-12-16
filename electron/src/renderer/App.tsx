import { useEffect } from "react"
import { Columns2, History, Rows2, Settings, Zap } from "lucide-react"
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels"
import { type MenuCommand } from "@shared/ipc"
import { APP_VERSION, type RequestGroup } from "@shared/models"
import { getSelectedGroup, getSelectedRequest, useAppStore } from "./store"
import { RequestEditor } from "./components/editor/RequestEditor"
import { HistoryDetailModal } from "./components/history/HistoryDetailModal"
import { HistoryPane } from "./components/history/HistoryPane"
import { CollectionSettingsModal } from "./components/modals/CollectionSettingsModal"
import { ConfirmDialog } from "./components/modals/ConfirmDialog"
import { SettingsModal } from "./components/modals/SettingsModal"
import { ResponsePane } from "./components/response/ResponsePane"
import { Sidebar } from "./components/sidebar/Sidebar"

function hexToPillBackground(hex: string | undefined): string | undefined {
    if (!hex) {
        return undefined
    }
    const clean = hex.replace("#", "")
    if (clean.length !== 6) {
        return undefined
    }
    const r = parseInt(clean.slice(0, 2), 16)
    const g = parseInt(clean.slice(2, 4), 16)
    const b = parseInt(clean.slice(4, 6), 16)
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
        return undefined
    }
    return `rgba(${r}, ${g}, ${b}, 0.16)`
}

function getDeleteCollectionMessage(group: RequestGroup): string {
    const count = group.requests.length
    if (count === 0) {
        return "This collection is empty. Deleting it cannot be undone."
    }
    return `Its ${count} request${count === 1 ? "" : "s"} go with it, along with the collection's auth and variables. This cannot be undone.`
}

function handleMenuCommand(command: MenuCommand): void {
    const store = useAppStore.getState()
    if (command === "new-request") {
        store.addRequestToCurrentCollection("http")
    } else if (command === "new-mcp-request") {
        store.addRequestToCurrentCollection("mcp")
    } else if (command === "new-collection") {
        store.addGroup()
    } else if (command === "reload") {
        void store.reload()
    } else if (command === "send") {
        void store.sendSelected()
    } else if (command === "cancel") {
        store.cancelSelected()
    } else if (command === "focus-url") {
        store.triggerFocusUrl()
    } else if (command === "duplicate") {
        store.duplicateSelected()
    } else if (command === "delete") {
        store.deleteSelected()
    } else if (command === "collection-settings") {
        store.editSettingsOfCurrentCollection()
    } else if (command === "toggle-history") {
        store.toggleHistory()
    } else if (command === "toggle-maximize") {
        store.toggleResponseMaximized()
    } else if (command === "toggle-layout") {
        store.toggleSideBySide()
    } else if (command === "open-settings") {
        store.setShowSettings(true)
    } else if (command === "appearance-system") {
        store.setAppearance("system")
    } else if (command === "appearance-light") {
        store.setAppearance("light")
    } else if (command === "appearance-dark") {
        store.setAppearance("dark")
    } else if (command === "appearance-black") {
        store.setAppearance("black")
    }
}

export function App() {
    const state = useAppStore()
    const selectedRequest = getSelectedRequest(state)
    const selectedGroup = getSelectedGroup(state)

    useEffect(() => {
        void useAppStore.getState().reload()
        const unsubscribe = window.api.onMenuCommand(handleMenuCommand)

        function handleBeforeUnload(): void {
            void useAppStore.getState().flushPendingSaves()
        }
        window.addEventListener("beforeunload", handleBeforeUnload)

        return () => {
            unsubscribe()
            window.removeEventListener("beforeunload", handleBeforeUnload)
        }
    }, [])

    useEffect(() => {
        const root = document.documentElement
        if (state.appearance === "system") {
            root.removeAttribute("data-theme")
        } else {
            root.setAttribute("data-theme", state.appearance)
        }
        void window.api.setAppearance(state.appearance)
    }, [state.appearance])

    const editingGroup = state.editingCollectionId !== null
        ? state.groups.find((g) => g.id === state.editingCollectionId) ?? null
        : null

    const pendingDeleteGroup = state.pendingDeleteGroupId !== null
        ? state.groups.find((g) => g.id === state.pendingDeleteGroupId) ?? null
        : null

    const isMac = window.api.platform === "darwin"
    const pillBg = hexToPillBackground(selectedGroup?.color)

    return (
        <div className="app-shell">
            <header className={`titlebar${isMac ? " is-mac" : ""}`}>
                <div className="titlebar-left">
                    {selectedGroup && (
                        <div
                            className="collection-pill"
                            style={pillBg ? { backgroundColor: pillBg } : undefined}
                            title={`Collection: ${selectedGroup.name}`}
                        >
                            <span
                                className="collection-dot"
                                style={{ backgroundColor: selectedGroup.color ?? "var(--text-tertiary)" }}
                            />
                            <span>{selectedGroup.name}</span>
                        </div>
                    )}
                </div>

                <div className="titlebar-center">
                    <span className="titlebar-title">
                        {selectedRequest?.name ?? "Local Postman"}
                    </span>
                    <span className="titlebar-subtitle">v{APP_VERSION}</span>
                </div>

                <div className="titlebar-right">
                    <button
                        type="button"
                        className="btn-icon"
                        onClick={state.toggleSideBySide}
                        title={
                            state.sideBySide
                                ? "Stack request above response (Cmd/Ctrl+\\)"
                                : "Request and response side by side (Cmd/Ctrl+\\)"
                        }
                    >
                        {state.sideBySide ? <Rows2 size={15} /> : <Columns2 size={15} />}
                    </button>
                    <button
                        type="button"
                        className={`btn-icon${state.showHistory ? " is-active" : ""}`}
                        onClick={state.toggleHistory}
                        title="Show or hide history (Cmd/Ctrl+Y)"
                    >
                        <History size={15} />
                    </button>
                    <button
                        type="button"
                        className="btn-icon"
                        onClick={() => state.setShowSettings(true)}
                        title="Settings (Cmd/Ctrl+,)"
                    >
                        <Settings size={15} />
                    </button>
                </div>
            </header>

            <main className="workspace-body">
                <PanelGroup direction="horizontal" autoSaveId="lp-main-columns">
                    <Panel defaultSize={20} minSize={14} maxSize={36}>
                        <Sidebar />
                    </Panel>
                    <PanelResizeHandle className="resize-handle-v" />

                    <Panel minSize={30}>
                        {selectedRequest ? (
                            state.responseMaximized ? (
                                <ResponsePane
                                    entry={state.responses[selectedRequest.id]}
                                    isSending={state.sendingIds.includes(selectedRequest.id)}
                                    isMaximized
                                    onToggleMaximize={state.toggleResponseMaximized}
                                />
                            ) : (
                                <PanelGroup
                                    key={state.sideBySide ? "side" : "stack"}
                                    direction={state.sideBySide ? "horizontal" : "vertical"}
                                    autoSaveId={state.sideBySide ? "lp-split-side" : "lp-split-stack"}
                                >
                                    <Panel defaultSize={state.sideBySide ? 50 : 45} minSize={20}>
                                        <RequestEditor request={selectedRequest} group={selectedGroup} />
                                    </Panel>
                                    <PanelResizeHandle
                                        className={state.sideBySide ? "resize-handle-v" : "resize-handle-h"}
                                    />
                                    <Panel minSize={20}>
                                        <ResponsePane
                                            entry={state.responses[selectedRequest.id]}
                                            isSending={state.sendingIds.includes(selectedRequest.id)}
                                            isMaximized={false}
                                            onToggleMaximize={state.toggleResponseMaximized}
                                        />
                                    </Panel>
                                </PanelGroup>
                            )
                        ) : (
                            <div className="empty-state">
                                <Zap size={32} />
                                <div className="empty-state-title">
                                    {state.groups.length === 0 ? "No Collections" : "No Request Selected"}
                                </div>
                                <div>
                                    {state.groups.length === 0
                                        ? "Create a collection to get started."
                                        : "Select a request in the sidebar, or add one with Cmd/Ctrl+N."}
                                </div>
                                <div style={{ marginTop: 8 }}>
                                    {state.groups.length === 0 ? (
                                        <button type="button" className="btn btn-primary" onClick={state.addGroup}>
                                            New Collection
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            className="btn"
                                            onClick={() => state.addRequestToCurrentCollection("http")}
                                        >
                                            New Request
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </Panel>

                    {state.showHistory && (
                        <>
                            <PanelResizeHandle className="resize-handle-v" />
                            <Panel defaultSize={22} minSize={15} maxSize={38}>
                                <HistoryPane />
                            </Panel>
                        </>
                    )}
                </PanelGroup>
            </main>

            {editingGroup && (
                <CollectionSettingsModal
                    group={editingGroup}
                    onSave={state.applyGroupSettings}
                    onClose={() => state.setEditingCollectionId(null)}
                />
            )}

            {pendingDeleteGroup && (
                <ConfirmDialog
                    title={`Delete "${pendingDeleteGroup.name}"?`}
                    message={getDeleteCollectionMessage(pendingDeleteGroup)}
                    confirmLabel="Delete"
                    onConfirm={() => state.deleteGroup(pendingDeleteGroup.id)}
                    onCancel={() => state.setPendingDeleteGroupId(null)}
                />
            )}

            {state.inspectedHistory && (
                <HistoryDetailModal
                    initialItem={state.inspectedHistory}
                    onClose={() => state.setInspectedHistory(null)}
                />
            )}

            {state.showSettings && (
                <SettingsModal onClose={() => state.setShowSettings(false)} />
            )}
        </div>
    )
}
