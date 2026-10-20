import AppKit
import PostmanCore
import SwiftUI
import WebKit

enum ResponseTab: String, CaseIterable, Identifiable {
    case preview, pretty, raw, headers
    var id: String { rawValue }
}

/// The response pane. A failed request still shows its response: only when
/// nothing came back at all (status 0) does it collapse to the bare message,
/// because a server's own explanation is nearly always more specific than ours.
struct ResponseView: View {
    let entry: ResponseEntry?
    let isSending: Bool
    var isMaximized = false
    var onToggleMaximize: (() -> Void)?

    var body: some View {
        // The last response stays in place, dimmed, while the next one is on its
        // way, so a send never blanks the pane and a fast one does not flash.
        ZStack {
            Group {
                if let entry {
                    if entry.response.isCancelled {
                        ContentUnavailableView(
                            "Cancelled",
                            systemImage: "stop.circle",
                            description: Text("Send the request again with ⌘↩.")
                        )
                    } else if entry.response.isBareFailure {
                        BareFailure(message: entry.response.error ?? "Request failed")
                    } else {
                        // Keyed by the entry, so each new response opens on its own default tab.
                        LoadedResponse(response: entry.response, isMaximized: isMaximized, onToggleMaximize: onToggleMaximize)
                            .id(entry.id)
                    }
                } else if !isSending {
                    ContentUnavailableView(
                        "No Response Yet",
                        systemImage: "arrow.down.left.circle",
                        description: Text("Send the request with ⌘↩ to see what comes back.")
                    )
                }
            }
            .opacity(isSending ? 0.35 : 1)
            .allowsHitTesting(!isSending)

            if isSending {
                SendingIndicator()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(.background)
        .animation(.smooth(duration: 0.2), value: isSending)
        .animation(.smooth(duration: 0.2), value: entry?.id)
    }
}

/// Shown only once a send has taken a moment; a local call that answers in a
/// few milliseconds should not flash a spinner.
private struct SendingIndicator: View {
    @State private var visible = false

    var body: some View {
        ProgressView("Sending…")
            .padding(.horizontal, 22)
            .padding(.vertical, 16)
            .glassEffect(.regular, in: .rect(cornerRadius: 16))
            .opacity(visible ? 1 : 0)
            .scaleEffect(visible ? 1 : 0.96)
            .task {
                try? await Task.sleep(for: .milliseconds(150))
                withAnimation(.smooth(duration: 0.2)) { visible = true }
            }
    }
}

private struct BareFailure: View {
    let message: String

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label("Request failed", systemImage: "xmark.octagon.fill")
                .font(.headline)
                .foregroundStyle(.red)
            Text(message)
                .font(monoFont)
                .foregroundStyle(.red)
                .textSelection(.enabled)
            Text("Nothing came back: no status, no headers, no body.")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .padding(20)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct LoadedResponse: View {
    let response: ApiResponse
    let isMaximized: Bool
    let onToggleMaximize: (() -> Void)?

    @State private var tab: ResponseTab
    @State private var pretty: String?
    @State private var wrap = true
    @State private var copied = false
    @State private var query = ""
    @State private var activeMatch = 0
    @State private var codeMatchCount = 0

    init(response: ApiResponse, isMaximized: Bool, onToggleMaximize: (() -> Void)?) {
        self.response = response
        self.isMaximized = isMaximized
        self.onToggleMaximize = onToggleMaximize
        // An HTML page is unreadable as source, so it opens on the rendered preview.
        _tab = State(initialValue: looksHTML(contentType: response.contentType, body: response.body) ? .preview : .pretty)
    }

    private var isHTML: Bool { looksHTML(contentType: response.contentType, body: response.body) }
    private var tabs: [ResponseTab] { isHTML ? [.preview, .pretty, .raw, .headers] : [.pretty, .raw, .headers] }

    private var language: CodeLanguage {
        if isHTML || looksXML(contentType: response.contentType, body: response.body) { return .markup }
        if response.contentType.lowercased().contains("json") || looksJSON(response.body) { return .json }
        return .plain
    }

    var body: some View {
        VStack(spacing: 0) {
            if let error = response.error {
                HStack(alignment: .top, spacing: 8) {
                    Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.red)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(error).font(smallMonoFont).foregroundStyle(.red).textSelection(.enabled)
                        Text("The server's own response is below.").font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer()
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(.red.opacity(0.08))
            }

            statusBar
            Divider()

            content
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .onChange(of: query) { activeMatch = 0 }
        .onChange(of: tab) { activeMatch = 0 }
        .task(id: response.body) {
            // Formatting a large body is real work; do it off the main thread.
            let body = response.body
            let contentType = response.contentType
            let isJSON = language == .json
            pretty = await Task.detached(priority: .userInitiated) {
                let pretty = prettyBody(body, contentType: contentType)
                return isJSON ? breakingEscapedNewlines(pretty) : pretty
            }.value
        }
    }

    /// One row when it fits; in a narrow pane (side by side) the view controls
    /// drop to a second row rather than squeezing the status into nothing.
    private var statusBar: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 12) {
                metrics
                Spacer(minLength: 8)
                controls()
            }
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 12) {
                    metrics
                    Spacer(minLength: 0)
                }
                HStack(spacing: 12) {
                    controls()
                    Spacer(minLength: 0)
                }
            }
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 12) {
                    metrics
                    Spacer(minLength: 0)
                }
                HStack(spacing: 12) {
                    controls(compact: true)
                    Spacer(minLength: 0)
                }
            }
        }
        .buttonStyle(.borderless)
        .font(.callout)
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
    }

    private var metrics: some View {
        HStack(spacing: 12) {
            StatusPill(status: response.status, text: "\(response.status) \(response.statusText)".trimmingCharacters(in: .whitespaces))
            Label(formatTime(response.timeMs), systemImage: "clock")
                .foregroundStyle(.secondary)
            Label(formatSize(response.sizeBytes), systemImage: "doc")
                .foregroundStyle(.secondary)
        }
        .lineLimit(1)
        .fixedSize()
    }

    private var viewPicker: some View {
        Picker("View", selection: $tab) {
            ForEach(tabs) { tab in
                Text(tab == .headers ? "Headers \(response.headers.count)" : tab.rawValue.capitalized).tag(tab)
            }
        }
    }

    private var matchCount: Int {
        switch tab {
        case .preview: 0
        case .pretty, .raw: codeMatchCount
        case .headers: response.headers.reduce(0) { $0 + searchMatches(in: $1.key, query: query).count + searchMatches(in: $1.value, query: query).count }
        }
    }

    private func step(_ by: Int) {
        guard matchCount > 0 else { return }
        activeMatch = (activeMatch + by + matchCount) % matchCount
    }

    private var searchField: some View {
        HStack(spacing: 6) {
            if !query.isEmpty {
                Text(matchCount == 0 ? "0" : "\(activeMatch + 1)/\(matchCount)")
                    .font(.caption.monospacedDigit())
                    .foregroundStyle(.secondary)
            }
            TextField("Search", text: $query)
                .textFieldStyle(.roundedBorder)
                .frame(width: 150)
                .onKeyPress(keys: [.return]) { press in
                    step(press.modifiers.contains(.shift) ? -1 : 1)
                    return .handled
                }
                .onKeyPress(.escape) {
                    query = ""
                    return .handled
                }
        }
        .disabled(tab == .preview)
    }

    /// `compact` swaps the segmented tabs for a pop-up, for panes too narrow for both.
    private func controls(compact: Bool = false) -> some View {
        HStack(spacing: 12) {
            searchField

            Group {
                if compact {
                    viewPicker.pickerStyle(.menu)
                } else {
                    viewPicker.pickerStyle(.segmented)
                }
            }
            .labelsHidden()
            .fixedSize()

            Button {
                wrap.toggle()
            } label: {
                Image(systemName: wrap ? "text.word.spacing" : "arrow.left.and.right.text.vertical")
            }
            .help(wrap ? "Don't wrap lines" : "Wrap lines")
            .disabled(tab == .preview || tab == .headers)

            Button {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(response.body, forType: .string)
                copied = true
                Task {
                    try? await Task.sleep(for: .seconds(1.2))
                    copied = false
                }
            } label: {
                Image(systemName: copied ? "checkmark" : "doc.on.doc")
            }
            .help("Copy body")

            if let onToggleMaximize {
                Button(action: onToggleMaximize) {
                    Image(systemName: isMaximized ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right")
                }
                .help(isMaximized ? "Restore the editor (⇧⌘↩)" : "Give the response the whole pane (⇧⌘↩)")
            }
        }
        .fixedSize()
    }

    @ViewBuilder
    private var content: some View {
        switch tab {
        case .preview:
            HTMLPreview(html: response.body)
        case .pretty:
            if let pretty {
                CodeTextView(
                    text: .constant(pretty.isEmpty ? "(empty body)" : pretty), language: language, isEditable: false, wraps: wrap,
                    search: query, activeMatch: activeMatch, onMatchCount: { codeMatchCount = $0 }
                )
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        case .raw:
            CodeTextView(
                text: .constant(response.body.isEmpty ? "(empty body)" : response.body), language: .plain, isEditable: false, wraps: wrap,
                search: query, activeMatch: activeMatch, onMatchCount: { codeMatchCount = $0 }
            )
        case .headers:
            HeadersTable(headers: response.headers, search: query, activeMatch: activeMatch)
        }
    }
}

struct HeadersTable: View {
    let headers: [String: String]
    /// Off when the table sits inside a scroll view of its own.
    var scrolls = true
    var search = ""
    var activeMatch = 0

    var body: some View {
        if headers.isEmpty {
            Text("No headers.")
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if scrolls {
            ScrollView { grid.padding(14) }
        } else {
            grid
        }
    }

    /// Matches are numbered name before value, row by row, so the active one is the same hit the counter means.
    private var grid: some View {
        let names = headers.keys.sorted()
        var offsets: [String: Int] = [:]
        var seen = 0
        for name in names {
            offsets[name] = seen
            seen += searchMatches(in: name, query: search).count + searchMatches(in: headers[name] ?? "", query: search).count
        }
        return Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 6) {
            ForEach(names, id: \.self) { name in
                let first = offsets[name] ?? 0
                let nameHits = searchMatches(in: name, query: search).count
                GridRow(alignment: .firstTextBaseline) {
                    Text(highlighted(name, from: first))
                        .font(smallMonoFont.weight(.medium))
                        .foregroundStyle(Palette.accent)
                        .textSelection(.enabled)
                    Text(highlighted(headers[name] ?? "", from: first + nameHits))
                        .font(smallMonoFont)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                Divider()
            }
        }
    }
}

extension HeadersTable {
    /// `from` is the overall number of this text's first match.
    fileprivate func highlighted(_ text: String, from: Int) -> AttributedString {
        var result = AttributedString()
        var cursor = text.startIndex
        for (index, range) in searchMatches(in: text, query: search).enumerated() {
            guard let match = Range(range, in: text) else { continue }
            result += AttributedString(text[cursor..<match.lowerBound])
            var hit = AttributedString(text[match])
            hit.backgroundColor = Color(nsColor: .findHighlightColor).opacity(from + index == activeMatch ? 1 : 0.3)
            result += hit
            cursor = match.upperBound
        }
        result += AttributedString(text[cursor...])
        return result
    }
}

/// Renders an HTML body the way the web app's sandboxed iframe did: no
/// JavaScript, no cookies or storage that outlive it, and links do not navigate.
/// This is what makes an ORDS/APEX error page readable.
struct HTMLPreview: NSViewRepresentable {
    let html: String

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeNSView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.defaultWebpagePreferences.allowsContentJavaScript = false
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        return view
    }

    func updateNSView(_ view: WKWebView, context: Context) {
        guard context.coordinator.loaded != html else { return }
        context.coordinator.loaded = html
        view.loadHTMLString(html, baseURL: nil)
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate {
        var loaded: String?

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void
        ) {
            // The initial load only. A clicked link or a submitted form would
            // otherwise turn the preview into a browser.
            decisionHandler(navigationAction.navigationType == .other ? .allow : .cancel)
        }
    }
}
