import { useEffect, useState } from "react"
import {
    COLLECTION_COLORS,
    getGroupAuth,
    getGroupVariables,
    type AuthMode,
    type RequestGroup,
} from "@shared/models"
import { buildVariableMap } from "@core/resolve"
import { BasicAuthFields } from "../common/BasicAuthFields"
import { KeyValueEditor } from "../common/KeyValueEditor"

interface CollectionSettingsModalProps {
    group: RequestGroup
    onSave: (draft: RequestGroup) => void
    onClose: () => void
}

export function CollectionSettingsModal({ group, onSave, onClose }: CollectionSettingsModalProps) {
    const [draft, setDraft] = useState<RequestGroup>(() => structuredClone(group))

    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent): void {
            if (event.key === "Escape") {
                onClose()
            }
        }
        window.addEventListener("keydown", handleKeyDown)
        return () => window.removeEventListener("keydown", handleKeyDown)
    }, [onClose])

    const auth = getGroupAuth(draft)
    const variables = getGroupVariables(draft)
    const vars = buildVariableMap(variables)

    function setAuthMode(mode: AuthMode): void {
        setDraft((prev) => ({
            ...prev,
            auth: { ...getGroupAuth(prev), mode },
        }))
    }

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div
                className="modal-card"
                style={{ width: 620, maxHeight: "86vh" }}
                onClick={(event) => event.stopPropagation()}
            >
                <div className="modal-header">
                    <span style={{ fontWeight: 600, fontSize: 15 }}>Collection Settings</span>
                </div>

                <div className="modal-body">
                    <div className="form-section">
                        <div className="form-section-title">Name</div>
                        <input
                            type="text"
                            className="input"
                            value={draft.name}
                            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                        />
                    </div>

                    <div className="form-section">
                        <div className="form-section-title">Colour</div>
                        <div className="color-swatches">
                            {COLLECTION_COLORS.map((hex) => (
                                <button
                                    key={hex}
                                    type="button"
                                    className={`color-swatch${draft.color === hex ? " is-selected" : ""}`}
                                    style={{ backgroundColor: hex }}
                                    title={hex}
                                    onClick={() => setDraft({ ...draft, color: hex })}
                                />
                            ))}
                        </div>
                        <div className="form-section-help">
                            Tags the collection in the sidebar and tints the URL bar and toolbar while one of its requests is open.
                        </div>
                    </div>

                    <div className="form-section">
                        <div className="form-section-title">Variables: reference with {"{{key}}"}</div>
                        <KeyValueEditor
                            rows={variables}
                            keyPlaceholder="token"
                            valuePlaceholder="value"
                            onChange={(nextVars) => setDraft({ ...draft, variables: nextVars })}
                        />
                        <div className="form-section-help">
                            Available to every request in this collection, in the URL, params, headers, body and MCP arguments. Variables are stored in the collection file, so blank tokens before sharing it.
                        </div>
                    </div>

                    <div className="form-section" style={{ marginBottom: 0 }}>
                        <div className="form-section-title">Auth</div>
                        <div style={{ marginBottom: 12 }}>
                            <div className="segmented">
                                <button
                                    type="button"
                                    className={`segmented-btn${auth.mode === "none" ? " is-active" : ""}`}
                                    onClick={() => setAuthMode("none")}
                                >
                                    No auth
                                </button>
                                <button
                                    type="button"
                                    className={`segmented-btn${auth.mode === "basic" ? " is-active" : ""}`}
                                    onClick={() => setAuthMode("basic")}
                                >
                                    Basic
                                </button>
                            </div>
                        </div>

                        {auth.mode === "basic" ? (
                            <BasicAuthFields
                                basic={auth.basic}
                                vars={vars}
                                onChange={(basic) => setDraft({ ...draft, auth: { ...auth, basic } })}
                            />
                        ) : (
                            <div style={{ color: "var(--text-secondary)" }}>
                                Requests in this collection send no Authorization header unless they set their own.
                            </div>
                        )}
                        <div className="form-section-help">
                            The password is kept in secrets.json, not in the collection file, so the file can be shared as it is.
                        </div>
                    </div>
                </div>

                <div className="modal-footer">
                    <button type="button" className="btn" onClick={onClose}>
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                            onSave(draft)
                            onClose()
                        }}
                    >
                        Save
                    </button>
                </div>
            </div>
        </div>
    )
}
