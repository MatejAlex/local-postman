import { useEffect } from "react"
import { APP_VERSION, type Appearance } from "@shared/models"
import { useAppStore } from "../../store"

interface SettingsModalProps {
    onClose: () => void
}

const APPEARANCE_OPTIONS: { id: Appearance; label: string }[] = [
    { id: "system", label: "Match System" },
    { id: "light", label: "Light" },
    { id: "dark", label: "Dark" },
    { id: "black", label: "Black" },
]

export function SettingsModal({ onClose }: SettingsModalProps) {
    const appearance = useAppStore((s) => s.appearance)
    const setAppearance = useAppStore((s) => s.setAppearance)
    const storageDir = useAppStore((s) => s.storageDir)

    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent): void {
            if (event.key === "Escape") {
                onClose()
            }
        }
        window.addEventListener("keydown", handleKeyDown)
        return () => window.removeEventListener("keydown", handleKeyDown)
    }, [onClose])

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div
                className="modal-card"
                style={{ width: 520 }}
                onClick={(event) => event.stopPropagation()}
            >
                <div className="modal-header">
                    <span style={{ fontWeight: 600, fontSize: 15 }}>Settings</span>
                </div>

                <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div>
                        <div className="form-section-title">Appearance</div>
                        <div className="segmented">
                            {APPEARANCE_OPTIONS.map((option) => (
                                <button
                                    key={option.id}
                                    type="button"
                                    className={`segmented-btn${appearance === option.id ? " is-active" : ""}`}
                                    onClick={() => setAppearance(option.id)}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <div className="form-section-title">Storage</div>
                        <div className="mono" style={{ fontSize: 12, userSelect: "text", wordBreak: "break-all" }}>
                            {storageDir}
                        </div>
                    </div>

                    <div>
                        <div className="form-section-title">Version</div>
                        <div className="mono" style={{ fontSize: 12 }}>
                            v{APP_VERSION}
                        </div>
                    </div>
                </div>

                <div className="modal-footer">
                    <button type="button" className="btn btn-primary" onClick={onClose}>
                        Done
                    </button>
                </div>
            </div>
        </div>
    )
}
