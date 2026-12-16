import { create } from "zustand"
import {
    appearanceSchema,
    createFailureResponse,
    createHttpRequest,
    createMcpRequest,
    createRequestGroup,
    duplicateRequest,
    HISTORY_LIMIT,
    isCancelledResponse,
    moveItem,
    newId,
    type ApiRequest,
    type ApiResponse,
    type Appearance,
    type HistoryItem,
    type RequestGroup,
    type RequestKind,
} from "@shared/models"
import { buildWirePlan, RequestBuildError } from "@core/resolve"

export interface ResponseEntry {
    id: string
    response: ApiResponse
}

const STORAGE_KEYS = {
    selectedRequest: "lp.selectedRequest",
    sideBySide: "lp.sideBySide",
    appearance: "lp.appearance",
    collapsedCollections: "lp.collapsedCollections",
} as const

function readLocalString(key: string): string | null {
    try {
        return window.localStorage.getItem(key)
    } catch {
        return null
    }
}

function writeLocalString(key: string, value: string | null): void {
    try {
        if (value === null) {
            window.localStorage.removeItem(key)
        } else {
            window.localStorage.setItem(key, value)
        }
    } catch {
        // Ignore storage errors in restricted contexts.
    }
}

function readInitialAppearance(): Appearance {
    const raw = readLocalString(STORAGE_KEYS.appearance)
    const parsed = appearanceSchema.safeParse(raw)
    if (parsed.success) {
        return parsed.data
    }
    return "system"
}

function readInitialCollapsed(): string[] {
    const raw = readLocalString(STORAGE_KEYS.collapsedCollections)
    if (!raw) {
        return []
    }
    return raw.split(",").filter((id) => id.length > 0)
}

const SAVE_DEBOUNCE_MS = 400
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>()

interface AppState {
    groups: RequestGroup[]
    history: HistoryItem[]
    loadProblems: string[]
    storageDir: string
    isLoaded: boolean

    selection: string | null
    responses: Record<string, ResponseEntry>
    sendingIds: string[]
    replayingIds: string[]

    showHistory: boolean
    responseMaximized: boolean
    sideBySide: boolean
    appearance: Appearance
    collapsedGroups: string[]

    inspectedHistory: HistoryItem | null
    editingCollectionId: string | null
    pendingDeleteGroupId: string | null
    showSettings: boolean
    focusUrlTick: number
    renamingRequestId: string | null
    renamingCollectionId: string | null

    reload: () => Promise<void>
    flushPendingSaves: () => Promise<void>

    selectRequest: (id: string | null) => void
    updateRequest: (request: ApiRequest) => void
    addRequest: (groupId: string, kind: RequestKind) => void
    addRequestToCurrentCollection: (kind: RequestKind) => void
    duplicateRequestById: (requestId: string) => void
    duplicateSelected: () => void
    deleteRequestById: (requestId: string) => void
    deleteSelected: () => void
    renameRequest: (requestId: string, name: string) => void
    moveRequestInGroup: (groupId: string, fromIndex: number, toIndex: number) => void

    addGroup: () => void
    renameGroup: (groupId: string, name: string) => void
    applyGroupSettings: (draft: RequestGroup) => void
    editSettingsOfCurrentCollection: () => void
    deleteGroup: (groupId: string) => void
    moveGroupByOffset: (groupId: string, offset: number) => void
    moveGroupToIndex: (fromIndex: number, toIndex: number) => void
    toggleGroupCollapsed: (groupId: string) => void

    sendRequest: (request: ApiRequest) => Promise<void>
    sendSelected: () => Promise<void>
    cancelSelected: () => void
    replayHistoryItem: (item: HistoryItem, onResult?: (replayed: HistoryItem) => void) => Promise<void>
    clearHistory: () => void

    setShowHistory: (show: boolean) => void
    toggleHistory: () => void
    toggleResponseMaximized: () => void
    toggleSideBySide: () => void
    setAppearance: (appearance: Appearance) => void
    setInspectedHistory: (item: HistoryItem | null) => void
    setEditingCollectionId: (id: string | null) => void
    setPendingDeleteGroupId: (id: string | null) => void
    setShowSettings: (show: boolean) => void
    triggerFocusUrl: () => void
    setRenamingRequestId: (id: string | null) => void
    setRenamingCollectionId: (id: string | null) => void
}

function getGroupContainingRequest(groups: RequestGroup[], requestId: string): RequestGroup | null {
    for (const group of groups) {
        if (group.requests.some((req) => req.id === requestId)) {
            return group
        }
    }
    return null
}

function getRequestById(groups: RequestGroup[], requestId: string): ApiRequest | null {
    for (const group of groups) {
        for (const req of group.requests) {
            if (req.id === requestId) {
                return req
            }
        }
    }
    return null
}

function saveGroupNow(group: RequestGroup): void {
    const pending = saveTimers.get(group.id)
    if (pending !== undefined) {
        clearTimeout(pending)
        saveTimers.delete(group.id)
    }
    void window.api.saveGroup(group)
}

function scheduleGroupSave(groupId: string, getState: () => AppState): void {
    const existing = saveTimers.get(groupId)
    if (existing !== undefined) {
        clearTimeout(existing)
    }
    const timer = setTimeout(() => {
        saveTimers.delete(groupId)
        const group = getState().groups.find((g) => g.id === groupId)
        if (group) {
            void window.api.saveGroup(group)
        }
    }, SAVE_DEBOUNCE_MS)
    saveTimers.set(groupId, timer)
}

export const useAppStore = create<AppState>((set, get) => ({
    groups: [],
    history: [],
    loadProblems: [],
    storageDir: "",
    isLoaded: false,

    selection: readLocalString(STORAGE_KEYS.selectedRequest),
    responses: {},
    sendingIds: [],
    replayingIds: [],

    showHistory: true,
    responseMaximized: false,
    sideBySide: readLocalString(STORAGE_KEYS.sideBySide) === "true",
    appearance: readInitialAppearance(),
    collapsedGroups: readInitialCollapsed(),

    inspectedHistory: null,
    editingCollectionId: null,
    pendingDeleteGroupId: null,
    showSettings: false,
    focusUrlTick: 0,
    renamingRequestId: null,
    renamingCollectionId: null,

    reload: async () => {
        await get().flushPendingSaves()
        const snapshot = await window.api.loadStorage()
        const currentSelection = get().selection
        const selectionStillExists = currentSelection !== null
            && getRequestById(snapshot.groups, currentSelection) !== null
        const nextSelection = selectionStillExists ? currentSelection : null
        writeLocalString(STORAGE_KEYS.selectedRequest, nextSelection)

        set({
            groups: snapshot.groups,
            history: snapshot.history,
            loadProblems: snapshot.problems,
            storageDir: snapshot.storageDir,
            selection: nextSelection,
            isLoaded: true,
        })
    },

    flushPendingSaves: async () => {
        const currentGroups = get().groups
        for (const [groupId, timer] of saveTimers.entries()) {
            clearTimeout(timer)
            saveTimers.delete(groupId)
            const group = currentGroups.find((g) => g.id === groupId)
            if (group) {
                await window.api.saveGroup(group)
            }
        }
        await window.api.flushStorage()
    },

    selectRequest: (id) => {
        writeLocalString(STORAGE_KEYS.selectedRequest, id)
        set({ selection: id })
    },

    updateRequest: (updated) => {
        const groups = get().groups
        let targetGroupId: string | null = null
        const nextGroups = groups.map((group) => {
            const index = group.requests.findIndex((r) => r.id === updated.id)
            if (index === -1) {
                return group
            }
            targetGroupId = group.id
            const nextRequests = [...group.requests]
            nextRequests[index] = updated
            return { ...group, requests: nextRequests }
        })
        if (targetGroupId === null) {
            return
        }
        set({ groups: nextGroups })
        scheduleGroupSave(targetGroupId, get)
    },

    addRequest: (groupId, kind) => {
        const groups = get().groups
        const target = groups.find((g) => g.id === groupId)
        if (!target) {
            return
        }
        const created = kind === "mcp" ? createMcpRequest() : createHttpRequest()
        const updatedGroup: RequestGroup = {
            ...target,
            requests: [...target.requests, created],
        }
        const nextGroups = groups.map((g) => (g.id === groupId ? updatedGroup : g))
        const nextCollapsed = get().collapsedGroups.filter((id) => id !== groupId)
        writeLocalString(STORAGE_KEYS.collapsedCollections, nextCollapsed.join(","))
        writeLocalString(STORAGE_KEYS.selectedRequest, created.id)

        set((state) => ({
            groups: nextGroups,
            collapsedGroups: nextCollapsed,
            selection: created.id,
            focusUrlTick: state.focusUrlTick + 1,
        }))
        saveGroupNow(updatedGroup)
    },

    addRequestToCurrentCollection: (kind) => {
        const state = get()
        const currentGroup = state.selection !== null
            ? getGroupContainingRequest(state.groups, state.selection)
            : null
        const target = currentGroup ?? state.groups[0] ?? null
        if (target !== null) {
            state.addRequest(target.id, kind)
            return
        }
        state.addGroup()
        const createdGroup = get().groups[get().groups.length - 1]
        if (createdGroup) {
            get().addRequest(createdGroup.id, kind)
        }
    },

    duplicateRequestById: (requestId) => {
        const groups = get().groups
        for (const group of groups) {
            const index = group.requests.findIndex((r) => r.id === requestId)
            if (index === -1) {
                continue
            }
            const copy = duplicateRequest(group.requests[index])
            const nextRequests = [...group.requests]
            nextRequests.splice(index + 1, 0, copy)
            const updatedGroup: RequestGroup = { ...group, requests: nextRequests }
            const nextGroups = groups.map((g) => (g.id === group.id ? updatedGroup : g))
            writeLocalString(STORAGE_KEYS.selectedRequest, copy.id)
            set({ groups: nextGroups, selection: copy.id })
            saveGroupNow(updatedGroup)
            return
        }
    },

    duplicateSelected: () => {
        const id = get().selection
        if (id !== null) {
            get().duplicateRequestById(id)
        }
    },

    deleteRequestById: (requestId) => {
        const state = get()
        for (const group of state.groups) {
            const index = group.requests.findIndex((r) => r.id === requestId)
            if (index === -1) {
                continue
            }
            const nextRequests = group.requests.filter((r) => r.id !== requestId)
            const updatedGroup: RequestGroup = { ...group, requests: nextRequests }
            const nextGroups = state.groups.map((g) => (g.id === group.id ? updatedGroup : g))
            const nextResponses = { ...state.responses }
            delete nextResponses[requestId]

            let nextSelection = state.selection
            if (state.selection === requestId) {
                if (nextRequests.length === 0) {
                    nextSelection = null
                } else {
                    const neighborIndex = Math.min(index, nextRequests.length - 1)
                    nextSelection = nextRequests[neighborIndex].id
                }
                writeLocalString(STORAGE_KEYS.selectedRequest, nextSelection)
            }

            set({
                groups: nextGroups,
                responses: nextResponses,
                selection: nextSelection,
            })
            saveGroupNow(updatedGroup)
            return
        }
    },

    deleteSelected: () => {
        const id = get().selection
        if (id !== null) {
            get().deleteRequestById(id)
        }
    },

    renameRequest: (requestId, name) => {
        const trimmed = name.trim()
        if (trimmed.length === 0) {
            return
        }
        const current = getRequestById(get().groups, requestId)
        if (!current || current.name === trimmed) {
            return
        }
        get().updateRequest({ ...current, name: trimmed })
    },

    moveRequestInGroup: (groupId, fromIndex, toIndex) => {
        const groups = get().groups
        const target = groups.find((g) => g.id === groupId)
        if (!target || fromIndex === toIndex) {
            return
        }
        const nextRequests = moveItem(target.requests, fromIndex, toIndex)
        const updatedGroup: RequestGroup = { ...target, requests: nextRequests }
        const nextGroups = groups.map((g) => (g.id === groupId ? updatedGroup : g))
        set({ groups: nextGroups })
        saveGroupNow(updatedGroup)
    },

    addGroup: () => {
        const current = get().groups
        const group = createRequestGroup({ order: current.length })
        set({
            groups: [...current, group],
            editingCollectionId: group.id,
        })
        saveGroupNow(group)
    },

    renameGroup: (groupId, name) => {
        const trimmed = name.trim()
        if (trimmed.length === 0) {
            return
        }
        const groups = get().groups
        const target = groups.find((g) => g.id === groupId)
        if (!target || target.name === trimmed) {
            return
        }
        const updatedGroup: RequestGroup = { ...target, name: trimmed }
        set({ groups: groups.map((g) => (g.id === groupId ? updatedGroup : g)) })
        saveGroupNow(updatedGroup)
    },

    applyGroupSettings: (draft) => {
        const groups = get().groups
        const target = groups.find((g) => g.id === draft.id)
        if (!target) {
            return
        }
        const trimmed = draft.name.trim()
        const updatedGroup: RequestGroup = {
            ...target,
            name: trimmed.length > 0 ? trimmed : target.name,
            auth: draft.auth,
            variables: draft.variables,
            color: draft.color,
        }
        set({ groups: groups.map((g) => (g.id === draft.id ? updatedGroup : g)) })
        saveGroupNow(updatedGroup)
    },

    editSettingsOfCurrentCollection: () => {
        const state = get()
        if (state.selection === null) {
            return
        }
        const group = getGroupContainingRequest(state.groups, state.selection)
        if (group) {
            set({ editingCollectionId: group.id })
        }
    },

    deleteGroup: (groupId) => {
        const state = get()
        const target = state.groups.find((g) => g.id === groupId)
        if (!target) {
            return
        }
        const pending = saveTimers.get(groupId)
        if (pending !== undefined) {
            clearTimeout(pending)
            saveTimers.delete(groupId)
        }
        const nextGroups = state.groups.filter((g) => g.id !== groupId)
        const nextResponses = { ...state.responses }
        for (const req of target.requests) {
            delete nextResponses[req.id]
        }
        let nextSelection = state.selection
        if (state.selection !== null && target.requests.some((r) => r.id === state.selection)) {
            nextSelection = null
            writeLocalString(STORAGE_KEYS.selectedRequest, null)
        }
        set({
            groups: nextGroups,
            responses: nextResponses,
            selection: nextSelection,
            pendingDeleteGroupId: null,
        })
        void window.api.deleteGroup(groupId)
    },

    moveGroupByOffset: (groupId, offset) => {
        const groups = get().groups
        const fromIndex = groups.findIndex((g) => g.id === groupId)
        if (fromIndex === -1) {
            return
        }
        const toIndex = fromIndex + offset
        if (toIndex < 0 || toIndex >= groups.length) {
            return
        }
        get().moveGroupToIndex(fromIndex, toIndex)
    },

    moveGroupToIndex: (fromIndex, toIndex) => {
        const groups = get().groups
        if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= groups.length || toIndex >= groups.length) {
            return
        }
        const reordered = moveItem(groups, fromIndex, toIndex).map((group, index) => ({
            ...group,
            order: index,
        }))
        set({ groups: reordered })
        for (const group of reordered) {
            saveGroupNow(group)
        }
    },

    toggleGroupCollapsed: (groupId) => {
        const current = get().collapsedGroups
        const next = current.includes(groupId)
            ? current.filter((id) => id !== groupId)
            : [...current, groupId].sort()
        writeLocalString(STORAGE_KEYS.collapsedCollections, next.join(","))
        set({ collapsedGroups: next })
    },

    sendRequest: async (request) => {
        const state = get()
        const group = getGroupContainingRequest(state.groups, request.id)
        let plan
        try {
            plan = buildWirePlan(request, group)
        } catch (error) {
            const message = error instanceof RequestBuildError ? error.message : "Invalid request."
            set((current) => ({
                responses: {
                    ...current.responses,
                    [request.id]: {
                        id: newId("resp"),
                        response: createFailureResponse(message),
                    },
                },
            }))
            return
        }

        const requestId = request.id
        const requestName = request.name
        const requestMethod = request.method
        set((current) => ({
            sendingIds: current.sendingIds.includes(requestId)
                ? current.sendingIds
                : [...current.sendingIds, requestId],
        }))

        let response: ApiResponse
        try {
            response = await window.api.sendRequest(requestId, plan)
        } catch (error) {
            const message = error instanceof Error ? error.message : "Request failed"
            response = createFailureResponse(message)
        }

        set((current) => ({
            sendingIds: current.sendingIds.filter((id) => id !== requestId),
            responses: {
                ...current.responses,
                [requestId]: {
                    id: newId("resp"),
                    response,
                },
            },
        }))

        if (isCancelledResponse(response)) {
            return
        }

        const historyItem: HistoryItem = {
            id: newId("h"),
            timestamp: Date.now(),
            name: requestName,
            method: requestMethod,
            url: plan.url,
            resolved: plan,
            response,
        }
        const nextHistory = [historyItem, ...get().history].slice(0, HISTORY_LIMIT)
        set({ history: nextHistory })
        void window.api.saveHistory(nextHistory)
    },

    sendSelected: async () => {
        const state = get()
        if (state.selection === null) {
            return
        }
        if (state.sendingIds.includes(state.selection)) {
            return
        }
        const request = getRequestById(state.groups, state.selection)
        if (!request) {
            return
        }
        await state.sendRequest(request)
    },

    cancelSelected: () => {
        const id = get().selection
        if (id !== null && get().sendingIds.includes(id)) {
            void window.api.cancelRequest(id)
        }
    },

    replayHistoryItem: async (item, onResult) => {
        const replayKey = `replay-${item.id}`
        set((current) => ({
            replayingIds: current.replayingIds.includes(item.id)
                ? current.replayingIds
                : [...current.replayingIds, item.id],
        }))

        let response: ApiResponse
        try {
            response = await window.api.sendRequest(replayKey, item.resolved)
        } catch (error) {
            const message = error instanceof Error ? error.message : "Request failed"
            response = createFailureResponse(message)
        }

        const replayed: HistoryItem = {
            ...item,
            id: newId("h"),
            timestamp: Date.now(),
            response,
        }
        const nextHistory = [replayed, ...get().history].slice(0, HISTORY_LIMIT)

        set((current) => ({
            replayingIds: current.replayingIds.filter((id) => id !== item.id),
            history: nextHistory,
            inspectedHistory: onResult ? current.inspectedHistory : replayed,
        }))
        void window.api.saveHistory(nextHistory)

        if (onResult) {
            onResult(replayed)
        }
    },

    clearHistory: () => {
        set({ history: [] })
        void window.api.saveHistory([])
    },

    setShowHistory: (show) => {
        set({ showHistory: show })
    },

    toggleHistory: () => {
        set((state) => ({ showHistory: !state.showHistory }))
    },

    toggleResponseMaximized: () => {
        set((state) => ({ responseMaximized: !state.responseMaximized }))
    },

    toggleSideBySide: () => {
        const next = !get().sideBySide
        writeLocalString(STORAGE_KEYS.sideBySide, String(next))
        set({ sideBySide: next })
    },

    setAppearance: (appearance) => {
        writeLocalString(STORAGE_KEYS.appearance, appearance)
        set({ appearance })
        void window.api.setAppearance(appearance)
    },

    setInspectedHistory: (item) => {
        set({ inspectedHistory: item })
    },

    setEditingCollectionId: (id) => {
        set({ editingCollectionId: id })
    },

    setPendingDeleteGroupId: (id) => {
        set({ pendingDeleteGroupId: id })
    },

    setShowSettings: (show) => {
        set({ showSettings: show })
    },

    triggerFocusUrl: () => {
        set((state) => ({ focusUrlTick: state.focusUrlTick + 1 }))
    },

    setRenamingRequestId: (id) => {
        set({ renamingRequestId: id })
    },

    setRenamingCollectionId: (id) => {
        set({ renamingCollectionId: id })
    },
}))

export function getSelectedRequest(state: AppState): ApiRequest | null {
    if (state.selection === null) {
        return null
    }
    return getRequestById(state.groups, state.selection)
}

export function getSelectedGroup(state: AppState): RequestGroup | null {
    if (state.selection === null) {
        return null
    }
    return getGroupContainingRequest(state.groups, state.selection)
}
