import {
    getMcpTargetLabel,
    isMcpMethodWithArguments,
    MCP_METHODS,
    type McpConfig,
    type McpMethod,
} from "@shared/models"
import { prettyJson } from "@core/formatting"
import { CodeEditor } from "../common/CodeEditor"

interface McpPanelProps {
    config: McpConfig
    onChange: (next: McpConfig) => void
}

export function McpPanel({ config, onChange }: McpPanelProps) {
    const targetLabel = getMcpTargetLabel(config.method)
    const takesArgs = isMcpMethodWithArguments(config.method)

    return (
        <div className="editor-section-pad" style={{ maxWidth: 720, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <label style={{ fontSize: 12, color: "var(--text-secondary)" }}>Method</label>
                <select
                    className="select mono"
                    style={{ minWidth: 220 }}
                    value={config.method}
                    onChange={(event) =>
                        onChange({ ...config, method: event.target.value as McpMethod })
                    }
                >
                    {MCP_METHODS.map((method) => (
                        <option key={method} value={method}>
                            {method}
                        </option>
                    ))}
                </select>
            </div>

            {targetLabel !== null && (
                <div>
                    <label style={{ display: "block", fontSize: 11, color: "var(--text-secondary)", marginBottom: 4 }}>
                        {targetLabel}
                    </label>
                    <input
                        type="text"
                        className="input mono"
                        placeholder={config.method === "resources/read" ? "file:///..." : "read_document"}
                        value={config.target}
                        onChange={(event) => onChange({ ...config, target: event.target.value })}
                        spellCheck={false}
                    />
                </div>
            )}

            {takesArgs && (
                <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                        <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>Arguments (JSON)</span>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => onChange({ ...config, args: prettyJson(config.args) })}
                        >
                            Beautify
                        </button>
                    </div>
                    <div
                        style={{
                            height: 180,
                            border: "1px solid var(--border)",
                            borderRadius: "var(--radius-md)",
                            overflow: "hidden",
                            background: "var(--bg-secondary)",
                        }}
                    >
                        <CodeEditor
                            value={config.args}
                            language="json"
                            onChange={(nextArgs) => onChange({ ...config, args: nextArgs })}
                        />
                    </div>
                </div>
            )}

            <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                {takesArgs
                    ? "Run the matching list method first to see the exact argument names. {{variables}} work here too."
                    : "Takes no arguments. Send it to see what this server offers."}
            </div>
        </div>
    )
}
