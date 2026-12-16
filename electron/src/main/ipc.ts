import { ipcMain, nativeTheme, type IpcMainInvokeEvent } from "electron"
import {
    cancelNetworkPayloadSchema,
    deleteGroupPayloadSchema,
    IPC_CHANNELS,
    saveGroupPayloadSchema,
    saveHistoryPayloadSchema,
    sendNetworkPayloadSchema,
    setAppearancePayloadSchema,
} from "@shared/ipc"
import { toNativeThemeSource, type ApiResponse, type StorageSnapshot } from "@shared/models"
import { sendWirePlan } from "@core/mcp"
import { type FileStorage } from "./storage"
import { ElectronNetTransport, RequestRegistry } from "./transport"

let activeStorage: FileStorage | null = null
const transport = new ElectronNetTransport()
const registry = new RequestRegistry()

function requireStorage(): FileStorage {
    if (activeStorage === null) {
        throw new Error("Storage has not been initialized.")
    }
    return activeStorage
}

async function handleStorageLoad(): Promise<StorageSnapshot> {
    return requireStorage().load()
}

async function handleStorageSaveGroup(_event: IpcMainInvokeEvent, rawPayload: unknown): Promise<void> {
    const { group } = saveGroupPayloadSchema.parse(rawPayload)
    await requireStorage().saveGroup(group)
}

async function handleStorageDeleteGroup(_event: IpcMainInvokeEvent, rawPayload: unknown): Promise<void> {
    const { groupId } = deleteGroupPayloadSchema.parse(rawPayload)
    await requireStorage().deleteGroup(groupId)
}

async function handleStorageSaveHistory(_event: IpcMainInvokeEvent, rawPayload: unknown): Promise<void> {
    const { history } = saveHistoryPayloadSchema.parse(rawPayload)
    await requireStorage().saveHistory(history)
}

async function handleStorageFlush(): Promise<void> {
    await requireStorage().flush()
}

async function handleNetworkSend(_event: IpcMainInvokeEvent, rawPayload: unknown): Promise<ApiResponse> {
    const { requestId, plan } = sendNetworkPayloadSchema.parse(rawPayload)
    const signal = registry.register(requestId)
    try {
        return await sendWirePlan(plan, transport, signal)
    } finally {
        registry.release(requestId)
    }
}

async function handleNetworkCancel(_event: IpcMainInvokeEvent, rawPayload: unknown): Promise<void> {
    const { requestId } = cancelNetworkPayloadSchema.parse(rawPayload)
    registry.cancel(requestId)
}

async function handleSetAppearance(_event: IpcMainInvokeEvent, rawPayload: unknown): Promise<void> {
    const { appearance } = setAppearancePayloadSchema.parse(rawPayload)
    nativeTheme.themeSource = toNativeThemeSource(appearance)
}

export function registerIpcHandlers(storage: FileStorage): void {
    activeStorage = storage
    ipcMain.handle(IPC_CHANNELS.storageLoad, handleStorageLoad)
    ipcMain.handle(IPC_CHANNELS.storageSaveGroup, handleStorageSaveGroup)
    ipcMain.handle(IPC_CHANNELS.storageDeleteGroup, handleStorageDeleteGroup)
    ipcMain.handle(IPC_CHANNELS.storageSaveHistory, handleStorageSaveHistory)
    ipcMain.handle(IPC_CHANNELS.storageFlush, handleStorageFlush)
    ipcMain.handle(IPC_CHANNELS.networkSend, handleNetworkSend)
    ipcMain.handle(IPC_CHANNELS.networkCancel, handleNetworkCancel)
    ipcMain.handle(IPC_CHANNELS.appSetAppearance, handleSetAppearance)
}
