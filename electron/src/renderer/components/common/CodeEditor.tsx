import { useEffect, useRef } from "react"
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands"
import { html } from "@codemirror/lang-html"
import { json } from "@codemirror/lang-json"
import { xml } from "@codemirror/lang-xml"
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language"
import { search, searchKeymap } from "@codemirror/search"
import { Compartment, EditorState, StateEffect, StateField, type Extension } from "@codemirror/state"
import { Decoration, type DecorationSet, EditorView, keymap, lineNumbers } from "@codemirror/view"
import { tags } from "@lezer/highlight"
import { getSearchMatches } from "@core/formatting"

export type CodeLanguage = "json" | "html" | "xml" | "plain"

interface SearchHighlightSpec {
    query: string
    activeIndex: number
}

const setSearchHighlightEffect = StateEffect.define<SearchHighlightSpec>()

const matchMark = Decoration.mark({ class: "cm-search-match" })
const activeMatchMark = Decoration.mark({ class: "cm-search-match-active" })

function buildSearchDecorations(docText: string, spec: SearchHighlightSpec): DecorationSet {
    if (spec.query.length === 0) {
        return Decoration.none
    }
    const matches = getSearchMatches(docText, spec.query)
    if (matches.length === 0) {
        return Decoration.none
    }
    const ranges = matches.map((match, index) => {
        const mark = index === spec.activeIndex ? activeMatchMark : matchMark
        return mark.range(match.start, match.start + match.length)
    })
    return Decoration.set(ranges)
}

const searchHighlightField = StateField.define<DecorationSet>({
    create() {
        return Decoration.none
    },
    update(decorations, transaction) {
        for (const effect of transaction.effects) {
            if (effect.is(setSearchHighlightEffect)) {
                return buildSearchDecorations(transaction.state.doc.toString(), effect.value)
            }
        }
        if (transaction.docChanged) {
            return decorations.map(transaction.changes)
        }
        return decorations
    },
    provide(field) {
        return EditorView.decorations.from(field)
    },
})

const editorHighlightStyle = HighlightStyle.define([
    { tag: tags.propertyName, color: "var(--accent)" },
    { tag: tags.string, color: "var(--color-green)" },
    { tag: tags.number, color: "var(--color-orange)" },
    { tag: tags.bool, color: "var(--color-purple)" },
    { tag: tags.null, color: "var(--text-tertiary)" },
    { tag: tags.tagName, color: "var(--color-blue)" },
    { tag: tags.attributeName, color: "var(--color-purple)" },
    { tag: tags.attributeValue, color: "var(--color-green)" },
    { tag: tags.comment, color: "var(--text-tertiary)", fontStyle: "italic" },
])

const baseTheme = EditorView.theme({
    "&": {
        color: "var(--text)",
    },
    ".cm-cursor": {
        borderLeftColor: "var(--text)",
    },
    "&.cm-focused": {
        outline: "none",
    },
    ".cm-activeLine": {
        backgroundColor: "transparent",
    },
    ".cm-selectionBackground, ::selection": {
        backgroundColor: "var(--accent-soft)",
    },
})

function getLanguageExtension(language: CodeLanguage): Extension {
    if (language === "json") {
        return json()
    }
    if (language === "html") {
        return html()
    }
    if (language === "xml") {
        return xml()
    }
    return []
}

interface CodeEditorProps {
    value: string
    language: CodeLanguage
    readOnly?: boolean
    wrapLines?: boolean
    searchQuery?: string
    activeMatch?: number
    onChange?: (value: string) => void
    onMatchCount?: (count: number) => void
}

export function CodeEditor({
    value,
    language,
    readOnly = false,
    wrapLines = true,
    searchQuery = "",
    activeMatch = 0,
    onChange,
    onMatchCount,
}: CodeEditorProps) {
    const hostRef = useRef<HTMLDivElement | null>(null)
    const viewRef = useRef<EditorView | null>(null)
    const languageComp = useRef(new Compartment())
    const wrapComp = useRef(new Compartment())
    const readOnlyComp = useRef(new Compartment())
    const onChangeRef = useRef(onChange)
    onChangeRef.current = onChange

    useEffect(() => {
        const host = hostRef.current
        if (!host) {
            return
        }

        const updateListener = EditorView.updateListener.of((update) => {
            if (update.docChanged && onChangeRef.current) {
                onChangeRef.current(update.state.doc.toString())
            }
        })

        const state = EditorState.create({
            doc: value,
            extensions: [
                lineNumbers(),
                history(),
                search(),
                keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
                syntaxHighlighting(editorHighlightStyle),
                baseTheme,
                searchHighlightField,
                languageComp.current.of(getLanguageExtension(language)),
                wrapComp.current.of(wrapLines ? EditorView.lineWrapping : []),
                readOnlyComp.current.of([
                    EditorState.readOnly.of(readOnly),
                    EditorView.editable.of(!readOnly),
                ]),
                updateListener,
            ],
        })

        const view = new EditorView({ state, parent: host })
        viewRef.current = view

        return () => {
            view.destroy()
            viewRef.current = null
        }
    }, [])

    useEffect(() => {
        const view = viewRef.current
        if (!view) {
            return
        }
        const current = view.state.doc.toString()
        if (current !== value) {
            view.dispatch({
                changes: { from: 0, to: current.length, insert: value },
            })
        }
    }, [value])

    useEffect(() => {
        const view = viewRef.current
        if (!view) {
            return
        }
        view.dispatch({
            effects: languageComp.current.reconfigure(getLanguageExtension(language)),
        })
    }, [language])

    useEffect(() => {
        const view = viewRef.current
        if (!view) {
            return
        }
        view.dispatch({
            effects: wrapComp.current.reconfigure(wrapLines ? EditorView.lineWrapping : []),
        })
    }, [wrapLines])

    useEffect(() => {
        const view = viewRef.current
        if (!view) {
            return
        }
        view.dispatch({
            effects: readOnlyComp.current.reconfigure([
                EditorState.readOnly.of(readOnly),
                EditorView.editable.of(!readOnly),
            ]),
        })
    }, [readOnly])

    useEffect(() => {
        const view = viewRef.current
        if (!view) {
            return
        }
        const docText = view.state.doc.toString()
        const matches = getSearchMatches(docText, searchQuery)
        if (onMatchCount) {
            onMatchCount(matches.length)
        }
        const clampedIndex = matches.length > 0 ? activeMatch % matches.length : 0
        const effects: StateEffect<unknown>[] = [
            setSearchHighlightEffect.of({ query: searchQuery, activeIndex: clampedIndex }),
        ]
        if (matches.length > 0) {
            const target = matches[clampedIndex]
            effects.push(EditorView.scrollIntoView(target.start, { y: "center" }))
        }
        view.dispatch({ effects })
    }, [value, searchQuery, activeMatch, onMatchCount])

    return <div ref={hostRef} className="cm-host" />
}
