import { z } from "zod"
import {
    apiResponseSchema,
    appearanceSchema,
    historyItemSchema,
    requestGroupSchema,
    wirePlanSchema,
    type ApiResponse,
    type Appearance,
    type HistoryItem,
    type RequestGroup,
    type StorageSnapshot,
    type WirePlan,
} from "./models"

export const IPC_CHANNELS = {
    storageLoad: "storage:load",
    storageSaveGroup: "storage:saveGroup",
    storageDeleteGroup: "storage:deleteGroup",
    storageSaveHistory: "storage:saveHistory",
    storageFlush: "storage:flush",
    networkSend: "network:send",
    networkCancel: "network:cancel",
    appSetAppearance: "app:setAppearance",
    menuCommand: "menu:command",
} as const

export const menuCommandSchema = z.enum([
    "new-request",
    "new-mcp-request",
    "new-collection",
    "reload",
    "send",
    "cancel",
    "focus-url",
    "duplicate",
    "delete",
    "collection-settings",
    "toggle-history",
    "toggle-maximize",
    "toggle-layout",
    "open-settings",
    "appearance-system",
    "appearance-light",
    "appearance-dark",
    "appearance-black",
])
export type MenuCommand = z.infer<typeof menuCommandSchema>

export const saveGroupPayloadSchema = z.object({
    group: requestGroupSchema,
})

export const deleteGroupPayloadSchema = z.object({
    groupId: z.string(),
})

export const saveHistoryPayloadSchema = z.object({
    history: z.array(historyItemSchema),
})

export const sendNetworkPayloadSchema = z.object({
    requestId: z.string(),
    plan: wirePlanSchema,
})

export const cancelNetworkPayloadSchema = z.object({
    requestId: z.string(),
})

export const setAppearancePayloadSchema = z.object({
    appearance: appearanceSchema,
})

export const sendNetworkResultSchema = apiResponseSchema

export interface ElectronApi {
    loadStorage: () => Promise<StorageSnapshot>
    saveGroup: (group: RequestGroup) => Promise<void>
    deleteGroup: (groupId: string) => Promise<void>
    saveHistory: (history: HistoryItem[]) => Promise<void>
    flushStorage: () => Promise<void>
    sendRequest: (requestId: string, plan: WirePlan) => Promise<ApiResponse>
    cancelRequest: (requestId: string) => Promise<void>
    setAppearance: (appearance: Appearance) => Promise<void>
    onMenuCommand: (listener: (command: MenuCommand) => void) => () => void
    platform: NodeJS.Platform
}
