import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { getRequestBadge, type ApiRequest } from "@shared/models"
import { useAppStore } from "../../store"

interface RequestRowProps {
    request: ApiRequest
    groupId: string
    index: number
    isSelected: boolean
    isSending: boolean
    onContextMenu: (x: number, y: number, request: ApiRequest) => void
    onDragStartRequest: (groupId: string, index: number) => void
    onDropRequest: (groupId: string, toIndex: number) => void
    canAcceptDrop: boolean
}

export function RequestRow({
    request,
    groupId,
    index,
    isSelected,
    isSending,
    onContextMenu,
    onDragStartRequest,
    onDropRequest,
    canAcceptDrop,
}: RequestRowProps) {
    const selectRequest = useAppStore((s) => s.selectRequest)
    const renamingRequestId = useAppStore((s) => s.renamingRequestId)
    const setRenamingRequestId = useAppStore((s) => s.setRenamingRequestId)
    const renameRequest = useAppStore((s) => s.renameRequest)

    const isRenaming = renamingRequestId === request.id
    const [draftName, setDraftName] = useState(request.name)
    const [dragOver, setDragOver] = useState(false)
    const inputRef = useRef<HTMLInputElement | null>(null)

    useEffect(() => {
        if (isRenaming) {
            setDraftName(request.name)
            requestAnimationFrame(() => {
                inputRef.current?.focus()
                inputRef.current?.select()
            })
        }
    }, [isRenaming, request.name])

    function commitRename(): void {
        setRenamingRequestId(null)
        renameRequest(request.id, draftName)
    }

    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
        if (event.key === "Enter") {
            event.preventDefault()
            commitRename()
        } else if (event.key === "Escape") {
            event.preventDefault()
            setRenamingRequestId(null)
        }
    }

    const badge = getRequestBadge(request)

    return (
        <div
            className={`request-row${isSelected ? " is-selected" : ""}${dragOver ? " is-drag-over" : ""}`}
            title={request.url || request.name}
            draggable={!isRenaming}
            onClick={() => selectRequest(request.id)}
            onDoubleClick={() => setRenamingRequestId(request.id)}
            onContextMenu={(event) => {
                event.preventDefault()
                selectRequest(request.id)
                onContextMenu(event.clientX, event.clientY, request)
            }}
            onDragStart={(event) => {
                event.stopPropagation()
                event.dataTransfer.effectAllowed = "move"
                onDragStartRequest(groupId, index)
            }}
            onDragOver={(event) => {
                if (!canAcceptDrop) {
                    return
                }
                event.preventDefault()
                event.stopPropagation()
                setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
                if (!canAcceptDrop) {
                    return
                }
                event.preventDefault()
                event.stopPropagation()
                setDragOver(false)
                onDropRequest(groupId, index)
            }}
        >
            <span className={`method-badge method-${badge}`} style={{ width: 42 }}>
                {badge}
            </span>
            {isRenaming ? (
                <input
                    ref={inputRef}
                    className="inline-rename-input"
                    value={draftName}
                    onChange={(event) => setDraftName(event.target.value)}
                    onBlur={commitRename}
                    onKeyDown={handleKeyDown}
                    onClick={(event) => event.stopPropagation()}
                />
            ) : (
                <span className="request-name">{request.name}</span>
            )}
            {isSending && <span className="spinner" />}
        </div>
    )
}
