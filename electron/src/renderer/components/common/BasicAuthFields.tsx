import { useState } from "react"
import { AlertTriangle } from "lucide-react"
import { type BasicAuth } from "@shared/models"
import { getBasicAuthHeader, type Variables } from "@core/resolve"

interface BasicAuthFieldsProps {
    basic: BasicAuth
    vars: Variables
    onChange: (basic: BasicAuth) => void
}

export function BasicAuthFields({ basic, vars, onChange }: BasicAuthFieldsProps) {
    const [reveal, setReveal] = useState(false)
    const header = getBasicAuthHeader(basic, vars)

    function getHeaderPreview(): string {
        if (header === null) {
            return "None. Fill in a username or password."
        }
        if (reveal) {
            return `Authorization: ${header}`
        }
        return "Authorization: Basic ••••••••  (Show to reveal)"
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "78px 1fr", gap: "8px 10px", alignItems: "center" }}>
                <label style={{ color: "var(--text-secondary)", textAlign: "right", fontSize: 12 }}>
                    Username
                </label>
                <input
                    type="text"
                    className="input mono"
                    placeholder="user or {{db_user}}"
                    value={basic.username}
                    onChange={(event) => onChange({ ...basic, username: event.target.value })}
                    spellCheck={false}
                />
                <label style={{ color: "var(--text-secondary)", textAlign: "right", fontSize: 12 }}>
                    Password
                </label>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input
                        type={reveal ? "text" : "password"}
                        className="input mono"
                        placeholder="password or {{db_password}}"
                        value={basic.password}
                        onChange={(event) => onChange({ ...basic, password: event.target.value })}
                        spellCheck={false}
                    />
                    <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setReveal((prev) => !prev)}
                    >
                        {reveal ? "Hide" : "Show"}
                    </button>
                </div>
            </div>

            <label style={{ display: "flex", alignItems: "flex-start", gap: 8, cursor: "pointer" }}>
                <input
                    type="checkbox"
                    checked={basic.base64}
                    onChange={(event) => onChange({ ...basic, base64: event.target.checked })}
                    style={{ marginTop: 3 }}
                />
                <div>
                    <div>Base64 encode credentials</div>
                    <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                        Standard HTTP Basic, and what ORDS expects. Leave this on unless you are debugging.
                    </div>
                </div>
            </label>

            {!basic.base64 && (
                <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--color-orange)", fontSize: 11 }}>
                    <AlertTriangle size={14} />
                    <span>
                        Credentials will be sent verbatim. This is not valid HTTP Basic and most servers will reject it.
                    </span>
                </div>
            )}

            <div>
                <div style={{ fontSize: 11, color: "var(--text-secondary)", marginBottom: 4 }}>Header sent</div>
                <div
                    className="mono"
                    style={{
                        fontSize: 11.5,
                        color: "var(--text-secondary)",
                        padding: 8,
                        borderRadius: "var(--radius-md)",
                        background: "var(--bg-secondary)",
                        wordBreak: "break-all",
                        userSelect: "text",
                    }}
                >
                    {getHeaderPreview()}
                </div>
            </div>
        </div>
    )
}
