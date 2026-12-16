import { describe, expect, it } from "vitest"
import {
    createBasicAuth,
    createCollectionAuth,
    createHttpRequest,
    createKeyValue,
    createMcpConfig,
    createMcpRequest,
    createRequestAuth,
    createRequestGroup,
    type CollectionAuth,
    type KeyValue,
    type RequestGroup,
} from "@shared/models"
import {
    buildHttpWirePlan,
    buildMcpParams,
    buildMcpWirePlan,
    buildUrl,
    buildVariableMap,
    getBasicAuthHeader,
    getUndefinedVariables,
    RequestBuildError,
    substitute,
} from "@core/resolve"

describe("Substitution", () => {
    it("replaces defined variables", () => {
        expect(
            substitute("{{base}}/users/{{ id }}", { base: "https://x.dev", id: "7" }),
        ).toBe("https://x.dev/users/7")
    })

    it("leaves undefined variables verbatim", () => {
        expect(substitute("{{base}}/{{missing}}", { base: "b" })).toBe("b/{{missing}}")
    })

    it("handles unicode around variables", () => {
        expect(substitute("čau {{name}} 👋", { name: "Matěj" })).toBe("čau Matěj 👋")
    })

    it("reports undefined variables", () => {
        expect(getUndefinedVariables("{{a}}/{{b}}/{{a}}", { b: "1" })).toEqual(["a"])
    })

    it("ignores disabled and unnamed rows", () => {
        const rows = [
            createKeyValue("a", "1", true),
            createKeyValue("b", "2", false),
            createKeyValue(" ", "3", true),
        ]
        expect(buildVariableMap(rows)).toEqual({ a: "1" })
    })
})

describe("Request building", () => {
    function makeGroup(auth?: CollectionAuth, variables: KeyValue[] = []): RequestGroup {
        return createRequestGroup({ id: "group-1", name: "G", auth, variables })
    }

    it("appends encoded query params", () => {
        const url = buildUrl(
            "https://x.dev/a?z=1",
            [
                createKeyValue("q", "a b&c", true),
                createKeyValue("off", "x", false),
                createKeyValue("v", "{{v}}", true),
            ],
            { v: "é/" },
        )
        expect(url).toBe("https://x.dev/a?z=1&q=a%20b%26c&v=%C3%A9%2F")
    })

    it("basicAuthHeader encodes UTF-8", () => {
        const header = getBasicAuthHeader(createBasicAuth("ü", "{{pw}}", true), { pw: "s" })
        const expected = `Basic ${Buffer.from("ü:s", "utf8").toString("base64")}`
        expect(header).toBe(expected)
        expect(getBasicAuthHeader(createBasicAuth("u", "p", false), {})).toBe("Basic u:p")
        expect(getBasicAuthHeader(createBasicAuth(), {})).toBeNull()
    })

    it("request inherits collection auth", () => {
        const g = makeGroup(createCollectionAuth("basic", createBasicAuth("u", "p")))
        const plan = buildHttpWirePlan(createHttpRequest({ url: "https://x.dev" }), g)
        expect(plan.headers["Authorization"]).toBe("Basic dTpw")
    })

    it("request none overrides collection auth", () => {
        const g = makeGroup(createCollectionAuth("basic", createBasicAuth("u", "p")))
        const req = createHttpRequest({ url: "https://x.dev", auth: createRequestAuth("none") })
        expect(buildHttpWirePlan(req, g).headers["Authorization"]).toBeUndefined()
    })

    it("manual Authorization header wins", () => {
        const g = makeGroup(
            createCollectionAuth("basic", createBasicAuth("u", "p")),
            [createKeyValue("t", "abc")],
        )
        const req = createHttpRequest({
            url: "https://x.dev",
            headers: [createKeyValue("authorization", "Bearer {{t}}")],
        })
        const plan = buildHttpWirePlan(req, g)
        expect(plan.headers).toEqual({ authorization: "Bearer abc" })
    })

    it("json body gets Content-Type and GET drops body", () => {
        const post = createHttpRequest({
            method: "POST",
            url: "https://x.dev",
            body: '{"a":"{{v}}"}',
            bodyType: "json",
        })
        const plan = buildHttpWirePlan(post, makeGroup(undefined, [createKeyValue("v", "1")]))
        expect(plan.body).toBe('{"a":"1"}')
        expect(plan.headers["Content-Type"]).toBe("application/json")

        const get = { ...post, method: "GET" as const }
        expect(buildHttpWirePlan(get, null).body).toBeUndefined()
    })

    it("raw body is plain text unless a header says otherwise", () => {
        const raw = createHttpRequest({
            method: "POST",
            url: "https://x.dev",
            body: '{"a":1}',
            bodyType: "raw",
        })
        expect(buildHttpWirePlan(raw, null).headers["Content-Type"]).toBe("text/plain;charset=UTF-8")

        const withXml = {
            ...raw,
            headers: [createKeyValue("content-type", "application/xml")],
        }
        expect(buildHttpWirePlan(withXml, null).headers).toEqual({ "content-type": "application/xml" })
    })
})

describe("MCP params", () => {
    it("list methods take no params", () => {
        expect(buildMcpParams(createMcpConfig("tools/list"))).toEqual({})
    })

    it("call needs a target", () => {
        expect(() => buildMcpParams(createMcpConfig("tools/call"))).toThrow(RequestBuildError)
        expect(() => buildMcpParams(createMcpConfig("tools/call"))).toThrow("Tool name is required for tools/call.")
    })

    it("arguments must be an object", () => {
        expect(() => buildMcpParams(createMcpConfig("tools/call", "t", "[1]"))).toThrow(
            'Arguments must be a JSON object, e.g. {"query": "payrun"}.',
        )
        expect(() => buildMcpParams(createMcpConfig("tools/call", "t", "{nope"))).toThrow(
            "Arguments are not valid JSON.",
        )
    })

    it("call carries name and arguments", () => {
        const params = buildMcpParams(createMcpConfig("tools/call", " search ", '{"q": "x", "n": 2}'))
        expect(params).toEqual({ name: "search", arguments: { q: "x", n: 2 } })
    })

    it("built MCP request substitutes and is a POST", () => {
        const request = createMcpRequest({
            url: "{{host}}/mcp",
            mcp: createMcpConfig("resources/read", "file:///{{doc}}"),
        })
        const group = createRequestGroup({
            variables: [
                createKeyValue("host", "http://localhost:8000"),
                createKeyValue("doc", "a.md"),
            ],
        })
        const plan = buildMcpWirePlan(request, group)
        expect(plan.url).toBe("http://localhost:8000/mcp")
        expect(plan.method).toBe("POST")
        expect(plan.body).toBeUndefined()
        expect(plan.mcp).toEqual({ method: "resources/read", params: { uri: "file:///a.md" } })
    })
})
