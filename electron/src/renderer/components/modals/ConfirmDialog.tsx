import { useEffect } from "react"

interface ConfirmDialogProps {
    title: string
    message: string
    confirmLabel: string
    onConfirm: () => void
    onCancel: () => void
}

export function ConfirmDialog({
    title,
    message,
    confirmLabel,
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent): void {
            if (event.key === "Escape") {
                onCancel()
            }
        }
        window.addEventListener("keydown", handleKeyDown)
        return () => window.removeEventListener("keydown", handleKeyDown)
    }, [onCancel])

    return (
        <div className="modal-backdrop" onClick={onCancel}>
            <div
                className="modal-card"
                style={{ width: 420 }}
                onClick={(event) => event.stopPropagation()}
            >
                <div className="modal-header">
                    <span style={{ fontWeight: 600, fontSize: 15 }}>{title}</span>
                </div>
                <div className="modal-body">
                    <div style={{ color: "var(--text-secondary)" }}>{message}</div>
                </div>
                <div className="modal-footer">
                    <button type="button" className="btn" onClick={onCancel}>
                        Cancel
                    </button>
                    <button type="button" className="btn btn-danger" onClick={onConfirm}>
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    )
}
