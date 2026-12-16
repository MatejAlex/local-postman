import { join } from "path"
import { app, BrowserWindow } from "electron"
import { registerIpcHandlers } from "./ipc"
import { installApplicationMenu } from "./menu"
import { FileStorage } from "./storage"

const storage = new FileStorage()
let mainWindow: BrowserWindow | null = null

function createMainWindow(): BrowserWindow {
    const win = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 900,
        minHeight: 560,
        title: "Local Postman",
        titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
        webPreferences: {
            preload: join(__dirname, "../preload/index.js"),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
        },
    })

    const rendererUrl = process.env["ELECTRON_RENDERER_URL"]
    if (rendererUrl) {
        void win.loadURL(rendererUrl)
    } else {
        void win.loadFile(join(__dirname, "../renderer/index.html"))
    }

    win.on("closed", () => {
        mainWindow = null
    })

    return win
}

function handleActivate(): void {
    if (mainWindow === null) {
        mainWindow = createMainWindow()
    } else {
        mainWindow.show()
    }
}

function handleWindowAllClosed(): void {
    if (process.platform !== "darwin") {
        app.quit()
    }
}

async function handleBeforeQuit(): Promise<void> {
    await storage.flush()
}

async function bootstrap(): Promise<void> {
    await app.whenReady()
    registerIpcHandlers(storage)
    installApplicationMenu()
    mainWindow = createMainWindow()

    app.on("activate", handleActivate)
    app.on("window-all-closed", handleWindowAllClosed)
    app.on("before-quit", handleBeforeQuit)
}

void bootstrap()
