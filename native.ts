/*
 * XfceNotificationClick, a Vencord userplugin for Vesktop
 * Copyright (c) 2026 arikukaenbyou
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChildProcess, execFile, spawn } from "child_process";
import { app, IpcMainInvokeEvent } from "electron";

const BUS_NAME = "org.freedesktop.Notifications";
const OBJECT_PATH = "/org/freedesktop/Notifications";

/** NotificationClosed reason from the freedesktop spec: "dismissed by the user" */
const REASON_DISMISSED = 2;
/** How long a dismissal may wait for the matching web "close" event, and vice versa */
const MATCH_WINDOW_MS = 500;

let monitor: ChildProcess | null = null;
let buffer = "";
let dismissals: number[] = [];
let waiters: Array<(dismissed: boolean) => void> = [];
const invoked = new Set<string>();

function onDismissed() {
    const waiter = waiters.shift();
    if (waiter) waiter(true);
    else dismissals.push(Date.now());
}

function onLine(line: string) {
    // The server already reported a real click, so its close event is not ours to handle
    const action = /\.ActionInvoked \(uint32 (\d+),/.exec(line);
    if (action) {
        invoked.add(action[1]);
        return;
    }

    const closed = /\.NotificationClosed \(uint32 (\d+), (?:uint32 )?(\d+)\)/.exec(line);
    if (!closed) return;

    const wasInvoked = invoked.delete(closed[1]);
    if (!wasInvoked && Number(closed[2]) === REASON_DISMISSED) onDismissed();
}

function getServerName() {
    return new Promise<string>(resolve => {
        execFile("gdbus", [
            "call", "--session", "--timeout", "5",
            "--dest", BUS_NAME, "--object-path", OBJECT_PATH,
            "--method", `${BUS_NAME}.GetServerInformation`
        ], (err, stdout) => resolve(err ? "" : /^\('([^']*)'/.exec(stdout)?.[1] ?? ""));
    });
}

function kill() {
    monitor?.kill();
    monitor = null;
    buffer = "";
    dismissals = [];
    invoked.clear();
    waiters.splice(0).forEach(resolve => resolve(false));
}

app.on("will-quit", kill);

/** Starts listening. Returns false if this notification server doesn't need the workaround. */
export async function startWatching(_: IpcMainInvokeEvent, anyServer: boolean) {
    if (process.platform !== "linux") return false;
    if (!anyServer && !/xfce/i.test(await getServerName())) return false;

    kill();

    // Subscribes to the server's signals only. Those carry ids and reasons, never message contents.
    const child = spawn("gdbus", ["monitor", "--session", "--dest", BUS_NAME, "--object-path", OBJECT_PATH], {
        stdio: ["ignore", "pipe", "ignore"]
    });
    monitor = child;

    child.stdout!.setEncoding("utf8").on("data", (chunk: string) => {
        if (monitor !== child) return;
        const lines = (buffer + chunk).split("\n");
        buffer = lines.pop()!;
        lines.forEach(onLine);
    });
    child.on("exit", () => { if (monitor === child) kill(); });

    return new Promise<boolean>(resolve => {
        child.once("spawn", () => resolve(true));
        child.once("error", () => {
            if (monitor === child) kill();
            resolve(false);
        });
    });
}

export function stopWatching(_: IpcMainInvokeEvent) {
    kill();
}

/** Whether a notification that just closed was dismissed by the user, i.e. clicked. */
export function wasDismissed(_: IpcMainInvokeEvent) {
    if (!monitor) return false;

    const now = Date.now();
    dismissals = dismissals.filter(time => now - time < MATCH_WINDOW_MS);
    if (dismissals.length) {
        dismissals.shift();
        return true;
    }

    // The web event and the D-Bus signal race each other, so give the signal a moment
    return new Promise<boolean>(resolve => {
        const waiter = (dismissed: boolean) => {
            clearTimeout(timeout);
            resolve(dismissed);
        };
        const timeout = setTimeout(() => {
            waiters = waiters.filter(w => w !== waiter);
            resolve(false);
        }, MATCH_WINDOW_MS);
        waiters.push(waiter);
    });
}
