import fs from "fs/promises"
import os from "os"
import path from "path"
import { z } from "zod"
import {
    HISTORY_LIMIT,
    historyItemSchema,
    requestGroupSchema,
    secretsMapSchema,
    sortGroups,
    type BasicAuth,
    type HistoryItem,
    type RequestGroup,
    type SecretsMap,
    type StorageSnapshot,
} from "@shared/models"

const SEED_COLLECTION_JSON = `{
  "id": "group-1",
  "name": "User Management",
  "requests": [
    {
      "id": "req-1",
      "name": "List users",
      "method": "GET",
      "url": "{{base_url}}/users",
      "params": [],
      "headers": [{ "key": "Accept", "value": "application/json", "enabled": true }],
      "body": "",
      "bodyType": "none"
    },
    {
      "id": "req-2",
      "name": "Create post",
      "method": "POST",
      "url": "{{base_url}}/posts",
      "params": [],
      "headers": [{ "key": "Content-Type", "value": "application/json", "enabled": true }],
      "body": "{\\n  \\"title\\": \\"Hello\\",\\n  \\"body\\": \\"From local-postman\\",\\n  \\"userId\\": 1\\n}",
      "bodyType": "json"
    }
  ],
  "variables": [
    { "key": "base_url", "value": "https://jsonplaceholder.typicode.com", "enabled": true }
  ],
  "color": "#3b82f6",
  "order": 0
}
`

const GROUP_ID_PATTERN = /^group-[A-Za-z0-9_-]+$/

export function getDefaultStorageDir(): string {
    const custom = process.env["LOCAL_POSTMAN_DIR"]
    if (custom && custom.trim().length > 0) {
        if (custom === "~") {
            return os.homedir()
        }
        if (custom.startsWith("~/") || custom.startsWith("~\\")) {
            return path.join(os.homedir(), custom.slice(2))
        }
        return path.resolve(custom)
    }
    return path.join(os.homedir(), ".local-postman")
}

export function getGroupFilePath(directory: string, id: string): string | null {
    if (!GROUP_ID_PATTERN.test(id)) {
        return null
    }
    return path.join(directory, `${id}.json`)
}

export function forEachPasswordSlot(
    group: RequestGroup,
    key: string,
    visitor: (slot: string, basic: BasicAuth) => void,
): void {
    if (group.auth !== undefined) {
        visitor(key, group.auth.basic)
    }
    for (const request of group.requests) {
        if (request.auth !== undefined) {
            visitor(`${key}/${request.id}`, request.auth.basic)
        }
    }
}

export function extractPasswords(group: RequestGroup, key: string, secrets: SecretsMap): boolean {
    let changed = false
    forEachPasswordSlot(group, key, (slot, basic) => {
        if (basic.password.length === 0) {
            if (Object.prototype.hasOwnProperty.call(secrets, slot)) {
                delete secrets[slot]
                changed = true
            }
            return
        }
        if (secrets[slot] !== basic.password) {
            secrets[slot] = basic.password
            changed = true
        }
        basic.password = ""
    })
    return changed
}

export function liftInlinePasswords(group: RequestGroup, key: string, secrets: SecretsMap): boolean {
    let lifted = false
    forEachPasswordSlot(group, key, (slot, basic) => {
        if (basic.password.length > 0 && !Object.prototype.hasOwnProperty.call(secrets, slot)) {
            secrets[slot] = basic.password
            lifted = true
        }
    })
    if (lifted) {
        forEachPasswordSlot(group, key, (_slot, basic) => {
            basic.password = ""
        })
    }
    return lifted
}

export function applyPasswords(group: RequestGroup, key: string, secrets: SecretsMap): void {
    forEachPasswordSlot(group, key, (slot, basic) => {
        if (Object.prototype.hasOwnProperty.call(secrets, slot)) {
            basic.password = secrets[slot]
        }
    })
}

let tempCounter = 0

async function writeAtomicJson(filePath: string, value: unknown): Promise<void> {
    const content = `${JSON.stringify(value, null, 2)}\n`
    await writeAtomicText(filePath, content)
}

async function writeAtomicText(filePath: string, content: string): Promise<void> {
    tempCounter += 1
    const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}-${tempCounter}`
    await fs.writeFile(tempPath, content, "utf8")
    await fs.rename(tempPath, filePath)
}

/// Readable by its owner only. A no-op on Windows, where the file is left at
/// whatever the user's profile grants.
async function restrictToOwner(filePath: string): Promise<void> {
    try {
        await fs.chmod(filePath, 0o600)
    } catch {
        // Windows, or a filesystem without POSIX modes.
    }
}

export class FileStorage {
    readonly directory: string
    private queue: Promise<void> = Promise.resolve()

    constructor(directory: string = getDefaultStorageDir()) {
        this.directory = directory
    }

    private get secretsPath(): string {
        return path.join(this.directory, "secrets.json")
    }

    private get historyPath(): string {
        return path.join(this.directory, "history.json")
    }

    private enqueue<T>(operation: () => Promise<T>): Promise<T> {
        const run = this.queue.then(operation, operation)
        this.queue = run.then(
            () => undefined,
            () => undefined,
        )
        return run
    }

    async load(): Promise<StorageSnapshot> {
        return this.enqueue(async () => {
            await this.ensureDirectory()
            const secrets = await this.readSecrets()
            const groups: RequestGroup[] = []
            const problems: string[] = []
            const seenIds = new Set<string>()
            let lifted = false

            let files: string[] = []
            try {
                files = await fs.readdir(this.directory)
            } catch {
                files = []
            }

            const groupFiles = files
                .filter((file) => file.startsWith("group-") && file.endsWith(".json"))
                .sort()

            for (const file of groupFiles) {
                const filePath = path.join(this.directory, file)
                try {
                    const rawText = await fs.readFile(filePath, "utf8")
                    const parsedJson: unknown = JSON.parse(rawText)
                    const group = requestGroupSchema.parse(parsedJson)
                    const key = file.slice(0, -".json".length)
                    // Loading keys secrets by file name but saving keys them by
                    // group.id, so the two have to agree. A collection file is
                    // made to be handed to someone else, and one whose id names
                    // a different file would quietly overwrite that collection
                    // on the first save and strand its secrets under the old key.
                    if (group.id !== key) {
                        problems.push(`${file}: its id is "${group.id}", so it was not loaded. Rename the file to ${group.id}.json, or change the id to ${key}.`)
                        continue
                    }
                    if (seenIds.has(group.id)) {
                        problems.push(`${file}: a collection with id "${group.id}" is already loaded, so this one was skipped.`)
                        continue
                    }
                    seenIds.add(group.id)
                    if (liftInlinePasswords(group, key, secrets)) {
                        lifted = true
                        await writeAtomicJson(filePath, group)
                    }
                    applyPasswords(group, key, secrets)
                    groups.push(group)
                } catch (error) {
                    const message = error instanceof Error ? error.message : String(error)
                    problems.push(`${file}: ${message}`)
                }
            }

            if (lifted) {
                await this.writeSecrets(secrets)
            }

            const history = await this.readHistory(problems)
            return {
                groups: sortGroups(groups),
                history,
                problems,
                storageDir: this.directory,
            }
        })
    }

    async saveGroup(group: RequestGroup): Promise<void> {
        return this.enqueue(async () => {
            const filePath = getGroupFilePath(this.directory, group.id)
            if (filePath === null) {
                return
            }
            await this.ensureDirectory()
            const secrets = await this.readSecrets()
            const stored = structuredClone(group)
            if (extractPasswords(stored, group.id, secrets)) {
                await this.writeSecrets(secrets)
            }
            await writeAtomicJson(filePath, stored)
        })
    }

    async deleteGroup(groupId: string): Promise<void> {
        return this.enqueue(async () => {
            const filePath = getGroupFilePath(this.directory, groupId)
            if (filePath === null) {
                return
            }
            const secrets = await this.readSecrets()
            const ownedKeys = Object.keys(secrets).filter(
                (key) => key === groupId || key.startsWith(`${groupId}/`),
            )
            if (ownedKeys.length > 0) {
                for (const key of ownedKeys) {
                    delete secrets[key]
                }
                await this.writeSecrets(secrets)
            }
            try {
                await fs.unlink(filePath)
            } catch {
                // Already deleted or never existed.
            }
        })
    }

    async saveHistory(history: HistoryItem[]): Promise<void> {
        return this.enqueue(async () => {
            await this.ensureDirectory()
            await writeAtomicJson(this.historyPath, history.slice(0, HISTORY_LIMIT))
            // History records whatever headers went out, credentials included,
            // so it is no less sensitive than secrets.json and is locked down
            // the same way. It is the one file here that is never shareable.
            await restrictToOwner(this.historyPath)
        })
    }

    async flush(): Promise<void> {
        await this.queue
    }

    private async ensureDirectory(): Promise<void> {
        await fs.mkdir(this.directory, { recursive: true })
        const existing = await fs.readdir(this.directory)
        if (existing.some((file) => file.endsWith(".json"))) {
            return
        }
        await writeAtomicText(path.join(this.directory, "group-1.json"), SEED_COLLECTION_JSON)
    }

    private async readSecrets(): Promise<SecretsMap> {
        try {
            const rawText = await fs.readFile(this.secretsPath, "utf8")
            const parsed = secretsMapSchema.safeParse(JSON.parse(rawText))
            if (parsed.success) {
                return { ...parsed.data }
            }
            return {}
        } catch {
            return {}
        }
    }

    private async writeSecrets(secrets: SecretsMap): Promise<void> {
        await writeAtomicJson(this.secretsPath, secrets)
        await restrictToOwner(this.secretsPath)
    }

    private async readHistory(problems: string[]): Promise<HistoryItem[]> {
        let rawText: string
        try {
            rawText = await fs.readFile(this.historyPath, "utf8")
        } catch {
            return []
        }

        try {
            const parsedArray = z.array(z.unknown()).parse(JSON.parse(rawText))
            const items: HistoryItem[] = []
            for (const entry of parsedArray) {
                const validated = historyItemSchema.safeParse(entry)
                if (validated.success) {
                    items.push(validated.data)
                }
            }
            return items
        } catch {
            problems.push("history.json could not be read")
            return []
        }
    }
}
