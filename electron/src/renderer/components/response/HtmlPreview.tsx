interface HtmlPreviewProps {
    html: string
}

export function HtmlPreview({ html }: HtmlPreviewProps) {
    return (
        <iframe
            className="html-preview-frame"
            title="HTML Preview"
            sandbox=""
            srcDoc={html}
        />
    )
}
