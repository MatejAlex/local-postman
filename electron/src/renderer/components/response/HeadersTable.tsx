import { type ReactNode } from "react"
import { getSearchMatches } from "@core/formatting"

interface HeadersTableProps {
    headers: Record<string, string>
    searchQuery?: string
    activeMatch?: number
    scrolls?: boolean
}

function renderHighlighted(text: string, query: string, offset: number, activeMatch: number): ReactNode {
    if (query.length === 0) {
        return text
    }
    const matches = getSearchMatches(text, query)
    if (matches.length === 0) {
        return text
    }

    const parts: ReactNode[] = []
    let cursor = 0
    matches.forEach((match, index) => {
        if (match.start > cursor) {
            parts.push(text.slice(cursor, match.start))
        }
        const isActive = offset + index === activeMatch
        parts.push(
            <mark key={`${match.start}-${index}`} className={`search-hit${isActive ? " is-active" : ""}`}>
                {text.slice(match.start, match.start + match.length)}
            </mark>,
        )
        cursor = match.start + match.length
    })
    if (cursor < text.length) {
        parts.push(text.slice(cursor))
    }
    return parts
}

export function countHeaderMatches(headers: Record<string, string>, query: string): number {
    if (query.length === 0) {
        return 0
    }
    let total = 0
    for (const [key, value] of Object.entries(headers)) {
        total += getSearchMatches(key, query).length + getSearchMatches(value, query).length
    }
    return total
}

export function HeadersTable({
    headers,
    searchQuery = "",
    activeMatch = 0,
    scrolls = true,
}: HeadersTableProps) {
    const names = Object.keys(headers).sort()
    if (names.length === 0) {
        return (
            <div className="empty-state" style={{ color: "var(--text-secondary)" }}>
                No headers.
            </div>
        )
    }

    let runningOffset = 0
    const rows = names.map((name) => {
        const value = headers[name] ?? ""
        const nameOffset = runningOffset
        const nameHits = getSearchMatches(name, searchQuery).length
        const valueOffset = nameOffset + nameHits
        const valueHits = getSearchMatches(value, searchQuery).length
        runningOffset = valueOffset + valueHits
        return { name, value, nameOffset, valueOffset }
    })

    const grid = (
        <div className="headers-grid">
            {rows.map((row) => (
                <div key={row.name} style={{ display: "contents" }}>
                    <div className="headers-key">
                        {renderHighlighted(row.name, searchQuery, row.nameOffset, activeMatch)}
                    </div>
                    <div className="headers-val">
                        {renderHighlighted(row.value, searchQuery, row.valueOffset, activeMatch)}
                    </div>
                    <div className="headers-divider" />
                </div>
            ))}
        </div>
    )

    if (!scrolls) {
        return grid
    }
    return <div className="headers-table-scroll">{grid}</div>
}
