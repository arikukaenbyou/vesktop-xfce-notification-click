/*
 * XfceNotificationClick, a Vencord userplugin for Vesktop
 * Copyright (c) 2026 arikukaenbyou
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType, PluginNative, StartAt } from "@utils/types";

const Native = VencordNative.pluginHelpers.XfceNotificationClick as PluginNative<typeof import("./native")>;
const logger = new Logger("XfceNotificationClick");

const settings = definePluginSettings({
    anyServer: {
        type: OptionType.BOOLEAN,
        description: "Also enable this for notification servers other than xfce4-notifyd. Only turn it on if clicking a notification merely closes it",
        default: false,
        restartNeeded: true
    }
});

let original: PropertyDescriptor | undefined;
let run = 0;

function wrapOnClick() {
    const descriptor = Object.getOwnPropertyDescriptor(Notification.prototype, "onclick");
    if (!descriptor?.set) return logger.error("Notification.onclick has no setter");

    original = descriptor;
    const handlers = new WeakMap<Notification, Notification["onclick"]>();

    Object.defineProperty(Notification.prototype, "onclick", {
        ...descriptor,
        set(this: Notification, handler: Notification["onclick"]) {
            const isNew = !handlers.has(this);
            handlers.set(this, handler);
            descriptor.set!.call(this, handler);
            if (!isNew) return;

            let clicked = false;
            this.addEventListener("click", () => clicked = true);
            this.addEventListener("close", async () => {
                if (clicked || !await Native.wasDismissed()) return;

                handlers.get(this)?.call(this, new Event("click"));
                // Vesktop focuses its window after real clicks only
                (window as any).VesktopNative?.win?.focus?.();
            }, { once: true });
        }
    });
}

function unwrapOnClick() {
    if (original) Object.defineProperty(Notification.prototype, "onclick", original);
    original = undefined;
}

export default definePlugin({
    name: "XfceNotificationClick",
    description: "Opens the message when you click a notification on Xfce, where xfce4-notifyd would only close it",
    authors: [{ name: "arikukaenbyou", id: 0n }],
    settings,
    startAt: StartAt.DOMContentLoaded,

    async start() {
        const current = ++run;
        const active = await Native.startWatching(settings.store.anyServer);
        if (current !== run) return;

        if (active) wrapOnClick();
        else logger.info("Not needed for this notification server, or gdbus is missing");
    },

    stop() {
        run++;
        unwrapOnClick();
        Native.stopWatching();
    }
});
