# Haku · Jellyfin

A Haku extension that shows what your own [Jellyfin](https://jellyfin.org) is playing and what's on it.

![The widgets on a Haku display, with made-up titles](docs/widgets-dark.png)

- **Now watching** (2×1, 2×2, 4×2 to 4×6): everyone watching, with the title, person, device and time left. Amber means Jellyfin is converting (transcoding) the video for that device. Long lists scroll by themselves.
- **Continue watching** (2×2, 4×2, 4×4): what one person hasn't finished, then their next episodes.
- **Recently added** (2×2, 4×2, 4×4): the newest movies and shows that person may see.
- **Media library** (2×2, 4×2): movies, shows, episodes and songs, what arrived this week, and free space on the media disk.

The widgets show the server's name beside the title. Turn off **Server name** in a widget's settings to hide it. They only show; they can't pause or start anything yet.

Full pages can show what is being watched, and how many movies, shows, episodes or songs you have.

## Set it up

Needs Haku 0.3.0.

1. In Jellyfin, open **Dashboard › API Keys** and add a key.
2. In Studio, install the extension from `satorusaka/haku-jellyfin`, add the integration, and enter Jellyfin's address and the key.

A Jellyfin API key has full administrator access; Jellyfin has no smaller ones. Haku encrypts it and sends it only to that address, and the extension only reads. Never commit a key to this repository.

In Haku, the server is a device with its people as parts. Choose a person for Continue watching and Recently added.

Haku follows Jellyfin over a WebSocket, so a start, pause or stop shows within seconds. Where a proxy doesn't pass WebSockets on, Haku asks every 15 seconds instead.

## Develop

Needs Node 24. `npm install` brings [haku-sdk](https://github.com/satorusaka/Haku/blob/main/docs/sdk/getting-started.md), which has everything else.

| Command | What |
| --- | --- |
| `npm run preview` | The widgets with made-up data, at http://127.0.0.1:5181, following your edits |
| `npm run dev -- --settings settings.json` | The module in Haku's sandbox against your own Jellyfin. Git ignores `settings.json`: `{ "address": "192.168.1.20:8096", "apiKey": "…" }` |
| `npm run build` | Rebuilds `release/` and `haku-extension.json` |
| `npm test` | The module in Haku's sandbox against a made-up Jellyfin |
| `npm run verify` | Checks the release matches the source, Haku accepts it and every widget fits. Needs Chrome or Chromium |

| Path | What |
| --- | --- |
| `haku.config.ts` | The extension: its version, widgets, settings and what the module may reach |
| `src/module.ts` | The module Haku runs in its sandbox: Jellyfin's API to reports |
| `src/capabilities.ts` | What the module reports to the four widgets |
| `src/watching.ts`, `src/continue.ts`, `src/recent.ts`, `src/library.ts` | The widgets; `src/parts.ts` holds what they share |
| `src/complications.ts` | The small readings for full pages |
| `release/`, `haku-extension.json` | What Haku installs. Generated: run `npm run build` |

Tested with Jellyfin 12.4.0.

## Release

Bump `version` in `haku.config.ts` (and a widget's own version if it changed), run `npm run build`, `npm test` and `npm run verify`, commit, then publish a GitHub Release whose tag is `v<version>`.

The icon is Jellyfin’s logo from [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) (Apache License 2.0), resized. It belongs to its owner, who has no part in this extension.
