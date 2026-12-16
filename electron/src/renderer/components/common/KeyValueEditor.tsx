import { X } from "lucide-react"
import { createKeyValue, type KeyValue } from "@shared/models"

interface KeyValueEditorProps {
    rows: KeyValue[]
    onChange: (rows: KeyValue[]) => void
    keyPlaceholder?: string
    valuePlaceholder?: string
}

function isBlankRow(row: KeyValue): boolean {
    return row.key.trim().length === 0 && row.value.trim().length === 0
}

export function KeyValueEditor({
    rows,
    onChange,
    keyPlaceholder = "Key",
    valuePlaceholder = "Value",
}: KeyValueEditorProps) {
    const displayRows = [...rows, createKeyValue("", "", true)]

    function updateField(index: number, patch: Partial<KeyValue>): void {
        if (index < rows.length) {
            const next = rows.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
            onChange(next)
            return
        }
        const created = { ...createKeyValue("", "", true), ...patch }
        if (!isBlankRow(created)) {
            onChange([...rows, created])
        }
    }

    function removeRow(index: number): void {
        if (index >= rows.length) {
            return
        }
        onChange(rows.filter((_row, idx) => idx !== index))
    }

    return (
        <div className="kv-grid">
            {displayRows.map((row, index) => {
                const isTrailingBlank = index === rows.length
                return (
                    <div key={index} style={{ display: "contents" }}>
                        <input
                            type="checkbox"
                            checked={row.enabled}
                            onChange={(event) => updateField(index, { enabled: event.target.checked })}
                            style={{ opacity: isTrailingBlank ? 0.35 : 1 }}
                            aria-label="Enabled"
                        />
                        <input
                            type="text"
                            className="input mono"
                            placeholder={keyPlaceholder}
                            value={row.key}
                            onChange={(event) => updateField(index, { key: event.target.value })}
                            spellCheck={false}
                        />
                        <input
                            type="text"
                            className="input mono"
                            placeholder={valuePlaceholder}
                            value={row.value}
                            onChange={(event) => updateField(index, { value: event.target.value })}
                            spellCheck={false}
                        />
                        <button
                            type="button"
                            className="btn-icon"
                            onClick={() => removeRow(index)}
                            disabled={isTrailingBlank}
                            style={{ opacity: isTrailingBlank ? 0 : 1 }}
                            title="Remove row"
                        >
                            <X size={13} />
                        </button>
                    </div>
                )
            })}
        </div>
    )
}
