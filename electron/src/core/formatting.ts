export type StatusClass = "success" | "redirect" | "clientError" | "serverError" | "none"

export interface SearchMatch {
    start: number
    length: number
}

export function formatTime(ms: number): string {
    if (ms < 1000) {
        return `${Math.round(ms)} ms`
    }
    return `${(ms / 1000).toFixed(2)} s`
}

export function formatSize(bytes: number): string {
    if (bytes < 1024) {
        return `${bytes} B`
    }
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function getStatusClass(status: number): StatusClass {
    if (status >= 200 && status < 300) {
        return "success"
    }
    if (status >= 300 && status < 400) {
        return "redirect"
    }
    if (status >= 400 && status < 500) {
        return "clientError"
    }
    if (status >= 500) {
        return "serverError"
    }
    return "none"
}

export function isJsonBody(body: string): boolean {
    const trimmed = body.trimStart()
    return trimmed.startsWith("{") || trimmed.startsWith("[")
}

export function isHtmlBody(contentType: string, body: string): boolean {
    if (contentType.toLowerCase().includes("html")) {
        return true
    }
    const head = body.trimStart().slice(0, 100).toLowerCase()
    return head.startsWith("<!doctype html") || head.startsWith("<html")
}

export function isXmlBody(contentType: string, body: string): boolean {
    if (contentType.toLowerCase().includes("xml")) {
        return true
    }
    return body.trimStart().startsWith("<?xml")
}

export function prettyJson(text: string): string {
    try {
        return JSON.stringify(JSON.parse(text), null, 2)
    } catch {
        return text
    }
}

export function breakingEscapedNewlines(json: string): string {
    let out = ""
    let i = 0
    while (i < json.length) {
        const ch = json[i]
        if (ch !== "\\" || i + 1 >= json.length) {
            out += ch
            i += 1
            continue
        }
        const next = json[i + 1]
        if (next === "n") {
            out += "\n"
            i += 2
        } else if (next === "r" && i + 3 < json.length && json[i + 2] === "\\" && json[i + 3] === "n") {
            out += "\n"
            i += 4
        } else {
            out += ch + next
            i += 2
        }
    }
    return out
}

const VOID_TAGS = new Set([
    "area", "base", "br", "col", "embed", "hr", "img",
    "input", "link", "meta", "param", "source", "track", "wbr",
])

const RAW_TEXT_TAGS = new Set(["script", "style", "pre", "textarea"])

const IMPLICIT_CLOSE: Record<string, Set<string>> = {
    li: new Set(["li"]),
    p: new Set(["p"]),
    dt: new Set(["dt", "dd"]),
    dd: new Set(["dt", "dd"]),
    tr: new Set(["tr"]),
    td: new Set(["td", "th"]),
    th: new Set(["td", "th"]),
    option: new Set(["option"]),
}

function extractTagName(tag: string): string {
    let i = 1
    if (tag[i] === "/") {
        i += 1
    }
    while (i < tag.length && /\s/.test(tag[i])) {
        i += 1
    }
    const start = i
    while (i < tag.length && /[A-Za-z0-9:_-]/.test(tag[i])) {
        i += 1
    }
    return tag.slice(start, i).toLowerCase()
}

function dedentBlock(block: string): string[] {
    const lines = block.split("\n").map((line) => line.trimEnd())
    while (lines.length > 0 && lines[0] === "") {
        lines.shift()
    }
    while (lines.length > 0 && lines[lines.length - 1] === "") {
        lines.pop()
    }
    const nonEmpty = lines.filter((line) => line.length > 0)
    if (nonEmpty.length === 0) {
        return lines
    }
    let shared = Number.MAX_SAFE_INTEGER
    for (const line of nonEmpty) {
        let count = 0
        while (count < line.length && /\s/.test(line[count])) {
            count += 1
        }
        if (count < shared) {
            shared = count
        }
    }
    return lines.map((line) => line.slice(shared))
}

export function prettyMarkup(markup: string): string {
    const lines: string[] = []
    const openTags: string[] = []
    let cursor = 0
    let lowerCache: string | null = null

    function getLower(): string {
        if (lowerCache === null) {
            lowerCache = markup.toLowerCase()
        }
        return lowerCache
    }

    function pushLine(text: string): void {
        if (text.length === 0) {
            lines.push("")
            return
        }
        const indent = "  ".repeat(Math.min(openTags.length, 30))
        lines.push(`${indent}${text}`)
    }

    while (cursor < markup.length) {
        const tagStart = markup.indexOf("<", cursor)
        if (tagStart === -1) {
            pushLine(markup.slice(cursor).trim())
            break
        }
        const text = markup.slice(cursor, tagStart).trim()
        if (text.length > 0) {
            pushLine(text)
        }

        if (markup.slice(tagStart, tagStart + 4) === "<!--") {
            const closeIdx = markup.indexOf("-->", tagStart)
            const stop = closeIdx === -1 ? markup.length : closeIdx + 3
            pushLine(markup.slice(tagStart, stop).trim())
            cursor = stop
            continue
        }

        const tagEnd = markup.indexOf(">", tagStart)
        if (tagEnd === -1) {
            pushLine(markup.slice(tagStart).trim())
            break
        }

        const tag = markup.slice(tagStart, tagEnd + 1)
        const name = extractTagName(tag)
        cursor = tagEnd + 1

        if (tag.startsWith("</")) {
            const openedAt = openTags.lastIndexOf(name)
            if (openedAt !== -1) {
                openTags.splice(openedAt)
            }
            pushLine(tag)
            continue
        }

        const previous = openTags[openTags.length - 1]
        if (previous !== undefined && IMPLICIT_CLOSE[name]?.has(previous)) {
            openTags.pop()
        }
        pushLine(tag)

        const closesItself = tag.endsWith("/>")
            || tag.startsWith("<!")
            || tag.startsWith("<?")
            || VOID_TAGS.has(name)
        if (closesItself) {
            continue
        }
        openTags.push(name)

        if (RAW_TEXT_TAGS.has(name)) {
            const folded = getLower()
            let stop = markup.length
            if (folded.length === markup.length) {
                const found = folded.indexOf(`</${name}`, cursor)
                if (found !== -1) {
                    stop = found
                }
            }
            for (const line of dedentBlock(markup.slice(cursor, stop))) {
                pushLine(line)
            }
            cursor = stop
        }
    }

    return lines.join("\n")
}

export function prettyBody(body: string, contentType: string): string {
    if (body.trim().length === 0) {
        return ""
    }
    if (isHtmlBody(contentType, body) || isXmlBody(contentType, body)) {
        return prettyMarkup(body)
    }
    if (contentType.toLowerCase().includes("json") || isJsonBody(body)) {
        return prettyJson(body)
    }
    return body
}

export function getSearchMatches(text: string, query: string): SearchMatch[] {
    if (query.length === 0) {
        return []
    }
    const lowerText = text.toLowerCase()
    const lowerQuery = query.toLowerCase()
    const matches: SearchMatch[] = []
    let from = 0
    while (from < lowerText.length) {
        const index = lowerText.indexOf(lowerQuery, from)
        if (index === -1) {
            break
        }
        matches.push({ start: index, length: query.length })
        from = index + query.length
    }
    return matches
}
