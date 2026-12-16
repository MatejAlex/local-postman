import { resolve } from "path"
import { defineConfig, externalizeDepsPlugin } from "electron-vite"
import react from "@vitejs/plugin-react"

export default defineConfig({
    main: {
        plugins: [externalizeDepsPlugin()],
        resolve: {
            alias: {
                "@shared": resolve("src/shared"),
                "@core": resolve("src/core"),
            },
        },
    },
    preload: {
        // No externalizeDepsPlugin here. The window runs with sandbox: true, and
        // a sandboxed preload cannot require() out of node_modules: externalising
        // zod left the bundle asking for a module it can never load, so the
        // preload died, contextBridge never ran, and the renderer came up blank
        // against an undefined window.api. Everything but electron is bundled in.
        build: {
            rollupOptions: {
                external: ["electron"],
            },
        },
        resolve: {
            alias: {
                "@shared": resolve("src/shared"),
            },
        },
    },
    renderer: {
        resolve: {
            alias: {
                "@shared": resolve("src/shared"),
                "@core": resolve("src/core"),
                "@renderer": resolve("src/renderer"),
            },
        },
        plugins: [react()],
    },
})
