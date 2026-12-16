import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron"
import {
    IPC_CHANNELS,
    menuCommandSchema,
    type ElectronApi,
    type MenuCommand,
} from "@shared/ipc"
import {
    type ApiResponse,
    type Appearance,
    type HistoryItem,
    type RequestGroup,
    type StorageSnapshot,
    type WirePlan,
} from "@shared/models"

function loadStorage(): Promise<StorageSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.storageLoad)
}

function saveGroup(group: RequestGroup): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.storageSaveGroup, { group })
}

function deleteGroup(groupId: string): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.storageDeleteGroup, { groupId })
}

function saveHistory(history: HistoryItem[]): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.storageSaveHistory, { history })
}

function flushStorage(): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.storageFlush)
}

function sendRequest(requestId: string, plan: WirePlan): Promise<ApiResponse> {
    return ipcRenderer.invoke(IPC_CHANNELS.networkSend, { requestId, plan })
}

function cancelRequest(requestId: string): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.networkCancel, { requestId })
}

function setAppearance(appearance: Appearance): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.appSetAppearance, { appearance })
}

function onMenuCommand(listener: (command: MenuCommand) => void): () => void {
    const handler = (_event: IpcRendererEvent, raw: unknown): void => {
        const parsed = menuCommandSchema.safeParse(raw)
        if (parsed.success) {
            listener(parsed.data)
        }
    }
    ipcRenderer.on(IPC_CHANNELS.menuCommand, handler)
    return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.menuCommand, handler)
    }
}

const api: ElectronApi = {
    loadStorage,
    saveGroup,
    deleteGroup,
    saveHistory,
    flushStorage,
    sendRequest,
    cancelRequest,
    setAppearance,
    onMenuCommand,
    platform: process.platform,
}

contextBridge.exposeInMainWorld("api", api)
