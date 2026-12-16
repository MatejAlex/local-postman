import fs from "fs/promises"
import os from "os"
import path from "path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
    createBasicAuth,
    createCollectionAuth,
    createHttpRequest,
    createRequestAuth,
    createRequestGroup,
    getHistoryBadge,
    getRequestKind,
    sortGroups,
    type HistoryItem,
} from "@shared/models"
import { FileStorage } from "../src/main/storage"

describe("FileStorage", () => {
    let dir: string
    let storage: FileStorage

    beforeEach(async () => {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), "lp-test-"))
        storage = new FileStorage(dir)
    })

    afterEach(async () => {
        await fs.rm(dir, { recursive: true, force: true })
    })

    async function readJson(file: string): Promise<unknown> {
        const text = await fs.readFile(path.join(dir, file), "utf8")
        return JSON.parse(text) as unknown
    }

    async function exists(file: string): Promise<boolean> {
        try {
            await fs.access(path.join(dir, file))
            return true
        } catch {
            return false
        }
    }

    it("seeds the sample collection on first run", async () => {
        const snapshot = await storage.load()
        expect(snapshot.groups.map((g) => g.name)).toEqual(["User Management"])
        expect(snapshot.groups[0].requests.length).toBe(2)
        expect(snapshot.problems).toEqual([])
    })

    it("stores passwords in secrets.json, not in the collection file", async () => {
        const group = createRequestGroup({
            id: "group-a",
            name: "A",
            auth: createCollectionAuth("basic", createBasicAuth("u", "collection-pw")),
            requests: [
                createHttpRequest({
                    id: "req-1",
                    auth: createRequestAuth("basic", createBasicAuth("r", "request-pw")),
                }),
            ],
        })

        await storage.saveGroup(group)
        await storage.flush()

        const fileText = await fs.readFile(path.join(dir, "group-a.json"), "utf8")
        expect(fileText).not.toContain("collection-pw")
        expect(fileText).not.toContain("request-pw")
        expect(await readJson("secrets.json")).toEqual({
            "group-a": "collection-pw",
            "group-a/req-1": "request-pw",
        })

        const loaded = (await storage.load()).groups.find((g) => g.id === "group-a")
        expect(loaded).toEqual(group)
    })

    it("clearing a password removes the secret", async () => {
        const group = createRequestGroup({
            id: "group-a",
            auth: createCollectionAuth("basic", createBasicAuth("u", "pw")),
        })
        await storage.saveGroup(group)
        const cleared = {
            ...group,
            auth: createCollectionAuth("basic", createBasicAuth("u", "")),
        }
        await storage.saveGroup(cleared)
        await storage.flush()

        expect(await readJson("secrets.json")).toEqual({})
    })

    it("lifts inline passwords from old files on load", async () => {
        const old = JSON.stringify({
            id: "group-old",
            name: "Old",
            requests: [
                {
                    id: "r1",
                    name: "R",
                    method: "GET",
                    url: "x",
                    params: [],
                    headers: [],
                    body: "",
                    bodyType: "none",
                },
            ],
            auth: {
                mode: "basic",
                basic: { username: "u", password: "inline", base64: true },
            },
        })
        await fs.writeFile(path.join(dir, "group-old.json"), old, "utf8")

        const loaded = await storage.load()
        const group = loaded.groups[0]
        expect(group).toBeDefined()
        expect(group.auth?.basic.password).toBe("inline")
        expect(getRequestKind(group.requests[0])).toBe("http")
        expect(group.requests[0].auth).toBeUndefined()
        expect(group.order).toBeUndefined()

        const fileText = await fs.readFile(path.join(dir, "group-old.json"), "utf8")
        expect(fileText).not.toContain("inline")
        expect(await readJson("secrets.json")).toEqual({ "group-old": "inline" })
    })

    it("deleting a collection drops its secrets", async () => {
        const group = createRequestGroup({
            id: "group-a",
            auth: createCollectionAuth("basic", createBasicAuth("", "pw")),
        })
        const other = createRequestGroup({
            id: "group-ab",
            auth: createCollectionAuth("basic", createBasicAuth("", "keep")),
        })
        await storage.saveGroup(group)
        await storage.saveGroup(other)
        await storage.deleteGroup("group-a")
        await storage.flush()

        expect(await readJson("secrets.json")).toEqual({ "group-ab": "keep" })
        expect(await exists("group-a.json")).toBe(false)
    })

    it("refuses ids that would leave the directory", async () => {
        await storage.saveGroup(createRequestGroup({ id: "group-../../evil" }))
        await storage.saveGroup(createRequestGroup({ id: "secrets" }))
        await storage.flush()
        expect(await exists("secrets.json")).toBe(false)
    })

    it("history round-trips and skips bad entries", async () => {
        const item: HistoryItem = {
            id: "h-1",
            timestamp: 1700000000000,
            name: "List",
            method: "POST",
            url: "http://x/mcp",
            resolved: {
                url: "http://x/mcp",
                method: "POST",
                headers: { a: "b" },
                mcp: {
                    method: "tools/call",
                    params: { name: "t", arguments: { n: 1 } },
                },
            },
            response: {
                status: 200,
                statusText: "",
                headers: {},
                body: "{}",
                contentType: "",
                timeMs: 12.5,
                sizeBytes: 2,
            },
        }
        await storage.saveHistory([item])
        await storage.flush()

        const raw = (await readJson("history.json")) as unknown[]
        raw.push({ broken: true })
        await fs.writeFile(path.join(dir, "history.json"), JSON.stringify(raw), "utf8")

        const history = (await storage.load()).history
        expect(history).toEqual([item])
        expect(getHistoryBadge(history[0])).toBe("MCP")
    })

    it("orders collections explicitly then by name", () => {
        const groups = [
            createRequestGroup({ name: "b" }),
            createRequestGroup({ name: "a" }),
            createRequestGroup({ name: "z", order: 0 }),
        ]
        expect(sortGroups(groups).map((g) => g.name)).toEqual(["z", "a", "b"])
    })

    it("sets 0600 permissions on secrets.json on POSIX", async () => {
        if (process.platform === "win32") {
            return
        }
        const group = createRequestGroup({
            id: "group-perm",
            auth: createCollectionAuth("basic", createBasicAuth("u", "secret")),
        })
        await storage.saveGroup(group)
        await storage.flush()
        const stat = await fs.stat(path.join(dir, "secrets.json"))
        expect(stat.mode & 0o777).toBe(0o600)
    })
    it("locks history.json down like secrets.json", async () => {
        if (process.platform === "win32") {
            return
        }
        await storage.saveHistory([])
        await storage.flush()
        const stat = await fs.stat(path.join(dir, "history.json"))
        expect(stat.mode & 0o777).toBe(0o600)
    })

    it("refuses a collection whose id does not match its file name", async () => {
        await fs.writeFile(
            path.join(dir, "group-ours.json"),
            JSON.stringify({ id: "group-theirs", name: "Shared", requests: [] }),
            "utf8",
        )
        const snapshot = await storage.load()
        expect(snapshot.groups.map((g) => g.id)).not.toContain("group-theirs")
        expect(snapshot.problems.join(" ")).toContain("group-ours.json")
        // The collection it names must not have been written over.
        await expect(fs.stat(path.join(dir, "group-theirs.json"))).rejects.toThrow()
    })

    it("keeps only the first of two files claiming one id", async () => {
        const body = (name: string) => JSON.stringify({ id: "group-dup", name, requests: [] })
        await fs.writeFile(path.join(dir, "group-dup.json"), body("first"), "utf8")
        await fs.writeFile(path.join(dir, "group-dup2.json"), body("second"), "utf8")
        const snapshot = await storage.load()
        expect(snapshot.groups.filter((g) => g.id === "group-dup")).toHaveLength(1)
        expect(snapshot.problems.join(" ")).toContain("group-dup2.json")
    })
})
