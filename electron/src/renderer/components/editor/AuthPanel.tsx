import {
    type CollectionAuth,
    type RequestAuth,
    type RequestAuthMode,
} from "@shared/models"
import { type Variables } from "@core/resolve"
import { BasicAuthFields } from "../common/BasicAuthFields"

interface AuthPanelProps {
    auth: RequestAuth
    collectionAuth: CollectionAuth | null
    vars: Variables
    onChange: (next: RequestAuth) => void
}

const AUTH_MODES: { id: RequestAuthMode; label: string }[] = [
    { id: "inherit", label: "Inherit" },
    { id: "basic", label: "Basic" },
    { id: "none", label: "No auth" },
]

export function AuthPanel({ auth, collectionAuth, vars, onChange }: AuthPanelProps) {
    function renderInheritNote() {
        if (collectionAuth && collectionAuth.mode === "basic") {
            const who = collectionAuth.basic.username.trim()
            const ending = collectionAuth.basic.base64 ? "." : ", sent unencoded."
            if (who.length === 0) {
                return `Using the collection's Basic auth${ending}`
            }
            return (
                <>
                    Using the collection&apos;s Basic auth as{" "}
                    <strong className="mono">{who}</strong>
                    {ending}
                </>
            )
        }
        return "This collection has no auth set, so this request sends none. Set it on the collection to cover every request at once."
    }

    return (
        <div className="editor-section-pad" style={{ maxWidth: 560, display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
                <div className="segmented">
                    {AUTH_MODES.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            className={`segmented-btn${auth.mode === item.id ? " is-active" : ""}`}
                            onClick={() => onChange({ ...auth, mode: item.id })}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            </div>

            {auth.mode === "inherit" && (
                <div style={{ color: "var(--text-secondary)" }}>{renderInheritNote()}</div>
            )}

            {auth.mode === "basic" && (
                <BasicAuthFields
                    basic={auth.basic}
                    vars={vars}
                    onChange={(basic) => onChange({ ...auth, basic })}
                />
            )}

            {auth.mode === "none" && (
                <div style={{ color: "var(--text-secondary)" }}>
                    No Authorization header is sent, even when the collection sets one.
                </div>
            )}
        </div>
    )
}
