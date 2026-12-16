import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from "electron"
import { IPC_CHANNELS, type MenuCommand } from "@shared/ipc"

function sendCommand(command: MenuCommand): void {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    if (win && !win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.menuCommand, command)
    }
}

function makeCommandClick(command: MenuCommand): () => void {
    return () => {
        sendCommand(command)
    }
}

export function installApplicationMenu(): void {
    const isMac = process.platform === "darwin"

    const fileSubmenu: MenuItemConstructorOptions[] = [
        {
            label: "New Request",
            accelerator: "CmdOrCtrl+N",
            click: makeCommandClick("new-request"),
        },
        {
            label: "New MCP Request",
            accelerator: "CmdOrCtrl+Alt+N",
            click: makeCommandClick("new-mcp-request"),
        },
        {
            label: "New Collection",
            accelerator: "CmdOrCtrl+Shift+N",
            click: makeCommandClick("new-collection"),
        },
        { type: "separator" },
        {
            label: "Reload from Disk",
            accelerator: "CmdOrCtrl+Shift+R",
            click: makeCommandClick("reload"),
        },
    ]

    if (!isMac) {
        fileSubmenu.push(
            { type: "separator" },
            {
                label: "Settings",
                accelerator: "CmdOrCtrl+,",
                click: makeCommandClick("open-settings"),
            },
            { type: "separator" },
            { role: "quit" },
        )
    }

    const template: MenuItemConstructorOptions[] = []

    if (isMac) {
        template.push({
            label: app.name,
            submenu: [
                { role: "about" },
                { type: "separator" },
                {
                    label: "Settings...",
                    accelerator: "CmdOrCtrl+,",
                    click: makeCommandClick("open-settings"),
                },
                { type: "separator" },
                { role: "services" },
                { type: "separator" },
                { role: "hide" },
                { role: "hideOthers" },
                { role: "unhide" },
                { type: "separator" },
                { role: "quit" },
            ],
        })
    }

    template.push(
        {
            label: "File",
            submenu: fileSubmenu,
        },
        {
            label: "Edit",
            submenu: [
                { role: "undo" },
                { role: "redo" },
                { type: "separator" },
                { role: "cut" },
                { role: "copy" },
                { role: "paste" },
                { role: "selectAll" },
            ],
        },
        {
            label: "Request",
            submenu: [
                {
                    label: "Send",
                    accelerator: "CmdOrCtrl+Return",
                    click: makeCommandClick("send"),
                },
                {
                    label: "Cancel",
                    accelerator: "CmdOrCtrl+.",
                    click: makeCommandClick("cancel"),
                },
                { type: "separator" },
                {
                    label: "Focus URL",
                    accelerator: "CmdOrCtrl+L",
                    click: makeCommandClick("focus-url"),
                },
                {
                    label: "Duplicate",
                    accelerator: "CmdOrCtrl+D",
                    click: makeCommandClick("duplicate"),
                },
                {
                    label: "Delete",
                    click: makeCommandClick("delete"),
                },
                { type: "separator" },
                {
                    label: "Collection Settings...",
                    accelerator: "CmdOrCtrl+Alt+,",
                    click: makeCommandClick("collection-settings"),
                },
            ],
        },
        {
            label: "View",
            submenu: [
                {
                    label: "Toggle History",
                    accelerator: "CmdOrCtrl+Y",
                    click: makeCommandClick("toggle-history"),
                },
                {
                    label: "Toggle Response Maximized",
                    accelerator: "CmdOrCtrl+Shift+Return",
                    click: makeCommandClick("toggle-maximize"),
                },
                {
                    label: "Toggle Side-by-Side Layout",
                    accelerator: "CmdOrCtrl+\\",
                    click: makeCommandClick("toggle-layout"),
                },
                { type: "separator" },
                {
                    label: "Appearance",
                    submenu: [
                        {
                            label: "Match System",
                            click: makeCommandClick("appearance-system"),
                        },
                        {
                            label: "Light",
                            click: makeCommandClick("appearance-light"),
                        },
                        {
                            label: "Dark",
                            click: makeCommandClick("appearance-dark"),
                        },
                        {
                            label: "Black",
                            click: makeCommandClick("appearance-black"),
                        },
                    ],
                },
                { type: "separator" },
                { role: "toggleDevTools" },
                { role: "resetZoom" },
                { role: "zoomIn" },
                { role: "zoomOut" },
                { role: "togglefullscreen" },
            ],
        },
        {
            label: "Window",
            submenu: isMac
                ? [{ role: "minimize" }, { role: "zoom" }, { type: "separator" }, { role: "front" }]
                : [{ role: "minimize" }, { role: "close" }],
        },
    )

    Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
