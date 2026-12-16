import { describe, expect, it } from "vitest"
import {
    breakingEscapedNewlines,
    formatSize,
    formatTime,
    getSearchMatches,
    isHtmlBody,
    prettyBody,
    prettyJson,
    prettyMarkup,
} from "@core/formatting"

describe("prettyJson", () => {
    it("indents like JSON.stringify and keeps key order", () => {
        const input = '{"z":1,"a":[1,{"b":null}],"e":{},"f":[],"s":"x, {y}: \\"q\\""}'
        const expected = [
            "{",
            '  "z": 1,',
            '  "a": [',
            "    1,",
            "    {",
            '      "b": null',
            "    }",
            "  ],",
            '  "e": {},',
            '  "f": [],',
            '  "s": "x, {y}: \\"q\\""',
            "}",
        ].join("\n")
        expect(prettyJson(input)).toBe(expected)
    })

    it("leaves invalid JSON alone", () => {
        expect(prettyJson("{nope")).toBe("{nope")
        expect(prettyJson("plain text")).toBe("plain text")
    })

    it("decodes unicode escapes like JSON.parse", () => {
        const input = '{"cz":"P\\u0159\\u00edli\\u0161","emoji":"\\ud83d\\ude00","keep":"\\u0022 \\u005c \\u0001"}'
        const expected = [
            "{",
            '  "cz": "Příliš",',
            '  "emoji": "😀",',
            '  "keep": "\\" \\\\ \\u0001"',
            "}",
        ].join("\n")
        expect(prettyJson(input)).toBe(expected)
    })

    it("reindents already pretty JSON", () => {
        expect(prettyJson('{\n    "a" :   [ ]\n}')).toBe('{\n  "a": []\n}')
    })
})

describe("prettyMarkup", () => {
    it("indents nested HTML", () => {
        const html = "<html><body><div><p>One<p>Two</div><br><pre>  keep\n    this</pre></body></html>"
        const expected = [
            "<html>",
            "  <body>",
            "    <div>",
            "      <p>",
            "        One",
            "      <p>",
            "        Two",
            "    </div>",
            "    <br>",
            "    <pre>",
            "      keep",
            "        this",
            "    </pre>",
            "  </body>",
            "</html>",
        ].join("\n")
        expect(prettyMarkup(html)).toBe(expected)
    })

    it("keeps comments and unclosed tags", () => {
        expect(prettyMarkup("<a><!-- c --><b")).toBe("<a>\n  <!-- c -->\n  <b")
    })
})

describe("Body sniffing and formatting", () => {
    it("prettyBody picks the formatter", () => {
        expect(prettyBody('{"a":1}', "text/plain")).toBe('{\n  "a": 1\n}')
        expect(prettyBody('<?xml version="1.0"?><a><b/></a>', "")).toBe(
            '<?xml version="1.0"?>\n<a>\n  <b/>\n</a>',
        )
        expect(prettyBody("hello", "text/plain")).toBe("hello")
        expect(isHtmlBody("", "  <!DOCTYPE html><html>")).toBe(true)
    })

    it("formats time and size", () => {
        expect(formatTime(123.4)).toBe("123 ms")
        expect(formatTime(1530)).toBe("1.53 s")
        expect(formatSize(512)).toBe("512 B")
        expect(formatSize(2048)).toBe("2.0 KB")
    })
})

describe("Escaped newlines", () => {
    it("breaks string newlines for reading", () => {
        expect(breakingEscapedNewlines('{"text": "line 1\\nline 2\\r\\nline 3"}')).toBe(
            '{"text": "line 1\nline 2\nline 3"}',
        )
    })

    it("leaves other escapes alone", () => {
        expect(
            breakingEscapedNewlines('{"path": "C:\\\\new", "q": "say \\"hi\\"", "t": "a\\tb"}'),
        ).toBe('{"path": "C:\\\\new", "q": "say \\"hi\\"", "t": "a\\tb"}')
    })
})

describe("Search matches", () => {
    it("finds every match ignoring case", () => {
        const matches = getSearchMatches('{"User_id": 1, "user_id": 2}', "user_ID")
        expect(matches).toEqual([
            { start: 2, length: 7 },
            { start: 16, length: 7 },
        ])
    })

    it("empty query matches nothing", () => {
        expect(getSearchMatches("abc", "")).toEqual([])
    })

    it("matches do not overlap", () => {
        expect(getSearchMatches("aaaa", "aa").length).toBe(2)
    })

    it("ranges are UTF-16", () => {
        expect(getSearchMatches("😀x", "x")).toEqual([{ start: 2, length: 1 }])
    })
})
