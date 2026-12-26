# XfceNotificationClick

A Vencord userplugin for [Vesktop](https://github.com/Vencord/Vesktop). On Xfce, clicking a Discord notification opens the message instead of only closing the bubble.

## Problem

`xfce4-notifyd` (checked in 0.9.7) closes a notification when you click its body. It never tells the app that the notification was clicked; only the small **Show** button does that. Vesktop and Discord handle clicks correctly, but on Xfce the click never reaches them.

## How it works

- The plugin listens to the notification server's D-Bus signals through `gdbus monitor`. These signals carry only a notification id and a close reason, never message contents.
- When a Discord notification closes because the user dismissed it, the plugin runs Discord's own click handler and focuses the Vesktop window.
- Notifications that expire, or that Discord closes itself, are ignored. If the server reports a real click, the plugin does nothing.
- It only turns on when the notification server is `xfce4-notifyd`. A setting enables it for other servers.

## Limitations

- Any mouse button counts as a click, because `xfce4-notifyd` doesn't say which one was used. A right click opens the message too.
- If another app's notification is dismissed within half a second of a Discord notification expiring, the plugin can mistake one for the other.
- Entries in the Xfce panel's notification log are not clickable. The plugin can't change that.

## Requirements

- Vesktop on Linux with Xfce
- `gdbus` (part of GLib, normally already installed)

## Installation

Userplugins need a Vencord build of your own. See the [Vencord docs](https://docs.vencord.dev/installing/custom-plugins/) for the prerequisites.

```bash
git clone https://github.com/Vendicated/Vencord.git
cd Vencord
pnpm install --frozen-lockfile
mkdir -p src/userplugins
git clone https://github.com/arikukaenbyou/vesktop-xfce-notification-click.git src/userplugins/xfceNotificationClick
pnpm build
```

Then, in Vesktop:

1. Open the Vesktop settings, go to the developer options and set the Vencord location to the `dist` folder you just built.
2. Restart Vesktop.
3. Enable **XfceNotificationClick** in the Vencord plugin settings and restart once more.

A custom build doesn't update itself. Run `git pull && pnpm build` in the Vencord folder to update.

## Tested with

Vesktop 1.7.2, Vencord 1.15.23 and xfce4-notifyd 0.9.7 on X11, using test notifications in a logged-out Vesktop: click, expiry, and closing by the app. Flatpak and Wayland are untested.

## License

GPL-3.0-or-later
