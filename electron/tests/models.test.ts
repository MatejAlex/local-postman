import { describe, expect, it } from "vitest"
import {
    appearanceSchema,
    areSameUtf8Bytes,
    CANCELLED_MESSAGE,
    createFailureResponse,
    createHttpRequest,
    createKeyValue,
    isCancelledResponse,
    newId,
    toNativeThemeSource,
} from "@shared/models"
import { menuCommandSchema } from "@shared/ipc"
import { getErrorMessage, SendError } from "@core/http"

describe("ApiRequest equality", () => {
    it("compares bodies by bytes", () => {
        const a = createHttpRequest({ id: "r", body: '{"name": "ř"}' })
        const b = { ...a }
        expect(areSameUtf8Bytes(a.body, b.body)).toBe(true)

        const precomposed = "\u0159"
        const decomposed = "r\u030C"
        expect(precomposed.normalize("NFC")).toBe(decomposed.normalize("NFC"))
        expect(areSameUtf8Bytes(precomposed, decomposed)).toBe(false)
        expect(areSameUtf8Bytes(precomposed, "\u0159")).toBe(true)
    })

    it("still compares the other fields", () => {
        const a = createHttpRequest({ id: "r", name: "One", url: "http://x" })
        const b = { ...a, name: "Two" }
        expect(a).not.toEqual(b)

        const c = { ...a, headers: [createKeyValue("A", "1")] }
        expect(a).not.toEqual(c)
    })

    it("sameBytes handles empty and large text", () => {
        expect(areSameUtf8Bytes("", "")).toBe(true)
        expect(areSameUtf8Bytes("", "a")).toBe(false)
        const big = "příliš žluťoučký kůň ".repeat(50_000)
        expect(areSameUtf8Bytes(big, `${big}`)).toBe(true)
        expect(areSameUtf8Bytes(big, `${big}x`)).toBe(false)
    })
})

describe("Cancelled response", () => {
    it("recognises cancellation and not other failures", () => {
        const abortErr = new DOMException("Aborted", "AbortError")
        const timeoutErr = new DOMException("Timed out", "TimeoutError")

        expect(isCancelledResponse(createFailureResponse(getErrorMessage(abortErr)))).toBe(true)
        expect(isCancelledResponse(createFailureResponse(getErrorMessage(timeoutErr)))).toBe(false)
        expect(isCancelledResponse(createFailureResponse(getErrorMessage(new SendError("timedOut"))))).toBe(false)
        expect(isCancelledResponse(createFailureResponse("Could not connect to the server."))).toBe(false)
        expect(
            isCancelledResponse({
                status: 499,
                statusText: "",
                headers: {},
                body: "",
                contentType: "",
                timeMs: 0,
                sizeBytes: 0,
                error: CANCELLED_MESSAGE,
            }),
        ).toBe(false)
    })
})

describe("ID generation", () => {
    it("matches prefix-<epoch_ms>-<5 alnum>", () => {
        expect(newId("group")).toMatch(/^group-\d{13}-[a-z0-9]{5}$/)
        expect(newId("req")).toMatch(/^req-\d{13}-[a-z0-9]{5}$/)
        expect(newId("h")).toMatch(/^h-\d{13}-[a-z0-9]{5}$/)
    })
})

describe("Appearance", () => {
    it("accepts black mode and maps it to dark for nativeTheme", () => {
        expect(appearanceSchema.parse("black")).toBe("black")
        expect(menuCommandSchema.parse("appearance-black")).toBe("appearance-black")

        expect(toNativeThemeSource("system")).toBe("system")
        expect(toNativeThemeSource("light")).toBe("light")
        expect(toNativeThemeSource("dark")).toBe("dark")
        expect(toNativeThemeSource("black")).toBe("dark")
    })
})
