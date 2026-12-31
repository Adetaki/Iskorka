<div align="center">

<img src="src/assets/iskorka-logo.jpg" alt="Iskorka logo" width="160">

# Iskorka

**Music. Atmosphere. Your own space.**

A desktop music player combining a local music library, online sources, and extensive interface customization.

[Русский](README.md) · [Download](https://github.com/Adetaki/Iskorka/releases/latest) · [All releases](https://github.com/Adetaki/Iskorka/releases) · [Report an issue](https://github.com/Adetaki/Iskorka/issues)

![Version](https://img.shields.io/badge/version-1.3.0-8b5cf6?style=flat-square)
![Platform](https://img.shields.io/badge/platform-Windows-18181b?style=flat-square&logo=windows)
![Tauri](https://img.shields.io/badge/Tauri-2-24c8db?style=flat-square&logo=tauri&logoColor=white)
![React](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)

</div>

---

## Contents

- [About](#about)
- [Screenshots](#screenshots)
- [Features](#features)
- [Music sources and connectivity](#music-sources-and-connectivity)
- [Installation](#installation)
- [Build from source](#build-from-source)
- [Technology stack](#technology-stack)
- [Data and privacy](#data-and-privacy)
- [Disclaimer](#disclaimer)
- [Known limitations](#known-limitations)
- [Bug reports and feature requests](#bug-reports-and-feature-requests)
- [Contributing](#contributing)
- [License](#license)

## About

**Iskorka** is a music player for Windows that brings local audio files and supported online sources into one application. The project focuses not only on playback, but also on personalization: users can customize the interface, themes, colors, backgrounds, and player behavior.

Iskorka is an independent project. It is not an official application of any third-party music platform it may interact with.

> **Source version in this archive: `1.3.0`.** Release-specific changes are published alongside each corresponding release.

## Screenshots

The screenshots below are included in the [`screens/`](screens/) directory.

<details open>
<summary><strong>Home and search</strong></summary>

| Home | Search |
|---|---|
| ![Iskorka home screen](screens/app-home.jpg) | ![Music search in Iskorka](screens/app-search.jpg) |

</details>

<details>
<summary><strong>Library and collections</strong></summary>

| Library | Favorites |
|---|---|
| ![Music library](screens/app-library.jpg) | ![Favorites](screens/app-favorites.jpg) |

| Playlists | History |
|---|---|
| ![Playlists](screens/app-playlists.jpg) | ![Listening history](screens/app-history.jpg) |

</details>

<details>
<summary><strong>Profile, queue, and settings</strong></summary>

| Profile | Playback queue |
|---|---|
| ![Profile](screens/app-profile.jpg) | ![Playback queue](screens/app-queue.jpg) |

| Settings | Customization studio |
|---|---|
| ![Settings](screens/app-settings.jpg) | ![Customization studio](screens/app-studio2.jpg) |

</details>

<details>
<summary><strong>Themes and appearance</strong></summary>

| Night theme | Theme example |
|---|---|
| ![Iskorka night theme](screens/app-ny-night.jpg) | ![Appearance themes](screens/app-themes-crop.jpg) |

</details>

## Features

### Music and playback
- Local audio files and supported online music sources.
- Track and artist search.
- Playback queue: add, remove, and reorder tracks.
- Shuffle and repeat modes.
- Volume and playback-speed controls.
- Next-track preloading and stream error handling.
- Playback session restoration between launches.

### Music library
- Local music collection.
- Favorite tracks.
- Playlist creation and editing.
- Listening history with configurable retention.
- User profile and listening statistics.

### Audio and lyrics
- Five-band equalizer with presets.
- Live frequency spectrum visualization.
- Lyrics display when lyrics data is available for a track.
- Synchronized lyrics and typewriter-style presentation.

### Personalization
- Built-in themes and custom color palettes.
- Accent color and background customization.
- Interface effects, transparency, and blur.
- Density, corner radius, and text scale settings.
- Profile customization, including backgrounds and profile images.

### Convenience
- Russian, English, Ukrainian, and Spanish interface languages.
- Sleep timer.
- Keyboard controls and context menus.
- Local persistence for user settings.
- Update checks through GitHub Releases with update signature verification.

## Music sources and connectivity

The `1.3.0` codebase includes integrations for the following sources and content types:

| Source | Notes |
|---|---|
| Local audio files | Plays files available on the device |
| SoundCloud | Search and stream resolution through the project integration |
| YouTube Music | Search and available stream resolution; an alternate source may be used for some playback failures |
| Yandex Music | Search and available stream resolution |

Online feature availability depends on the third-party service, region, network conditions, provider-side changes, and track availability. An integration does not guarantee that every track can be played.

### Network tools

The application includes network connection settings, SoundCloud domain availability diagnostics, and a local CIADPI tool. These are auxiliary networking features; their behavior depends on the user's system and network configuration. Iskorka is not a VPN service and does not guarantee access to third-party platforms.

## Installation

1. Open the [latest releases page](https://github.com/Adetaki/Iskorka/releases/latest).
2. Download the Windows installer from the release Assets section. A release may provide an `.exe` installer.
3. Run the installer and follow the setup instructions.
4. Launch Iskorka from the Start menu or its shortcut.

Only download installers from the official project repository's Releases page. If Windows displays a security warning, do not blindly disable system protection: verify the file source and review the release information first.

## Build from source

### Requirements

- Windows 10/11.
- [Node.js](https://nodejs.org/) — current LTS release.
- [Rust and Cargo](https://rustup.rs/).
- Microsoft C++ Build Tools with MSVC components.
- WebView2 Runtime (usually already available on modern Windows installations).

### Setup

Clone the repository and enter its directory:

```bash
git clone https://github.com/Adetaki/Iskorka.git
cd Iskorka
```

Install dependencies:

```bash
npm install
```

### Commands

```bash
# Start the Vite development server for the UI
npm run dev

# Type-check and build the frontend
npm run build

# Run the desktop application in development mode
npm run tauri dev

# Build the application and installer
npm run tauri build
```

The `npm run tauri build` command uses the Tauri configuration in `src-tauri/tauri.conf.json`. The current Windows bundle target is NSIS.

> **Developer note:** Never commit updater signing private keys, tokens, passwords, secret-bearing `.env` files, or personal configuration files. The updater public key embedded in the application configuration is not the private signing key.

## Technology stack

| Area | Technologies |
|---|---|
| Desktop runtime | Tauri 2 |
| Native layer | Rust, Cargo |
| UI | React 19, TypeScript |
| Frontend build | Vite |
| Styling | Tailwind CSS 4 and CSS |
| State management | Zustand |
| Audio streaming | HTML Audio, HLS.js, Web Audio API |
| Audio metadata | `lofty` |
| Networking | Rust, `reqwest`, Tokio |
| Updates | `tauri-plugin-updater`, GitHub Releases |

## Data and privacy

Iskorka stores some user data locally to restore application state and the user's music library. The application uses local interface storage and playback session data.

When online sources are used, the application communicates with the relevant third-party services. Those services may receive standard network information required to process requests. Their handling of such information is governed by their own policies, not by Iskorka.

- Do not include personal information, tokens, passwords, or private keys in public Issues.
- Do not publish configuration files containing secrets.
- Review logs and diagnostic files for personal information before sharing them.

This section describes general implementation behavior. It is not a promise of complete anonymity or a legal guarantee regarding data processing.

## Disclaimer

Iskorka is an independent third-party project. It is **not affiliated with, endorsed by, or supported by SoundCloud, YouTube, YouTube Music, Yandex, or any other third-party platform**, unless explicitly stated otherwise.

Service names, logos, trademarks, musical works, artwork, and other materials belong to their respective owners. References to third-party services in this README and in the application are solely for compatibility or source identification and do not imply a partnership.

The Iskorka developer does not claim ownership of third-party audio content and does not grant permission to copy, distribute, or publicly use it. Users are responsible for complying with applicable laws, third-party service terms, and copyright requirements when using the application.

Feature and source availability may change without prior notice. The project is provided **“AS IS”**, without warranties of uninterrupted operation, availability of specific content, or compatibility with future changes to third-party platforms.

## Known limitations

- Online sources depend on third-party services and may temporarily stop working after provider-side changes.
- Some tracks, lyrics, or cover images may be missing or unavailable in certain regions.
- Network tools do not guarantee circumvention of network restrictions and do not replace proper network configuration.
- The project is primarily targeted at Windows. Other platforms should not be considered supported unless a separate official release is provided.

## Bug reports and feature requests

Before opening an Issue:
1. Check whether the problem has already been reported in [existing Issues](https://github.com/Adetaki/Iskorka/issues).
2. Include your Iskorka version and Windows version.
3. Describe the steps to reproduce the issue and the expected behavior.
4. For UI issues, attach a screenshot. For playback issues, mention the source and the type of failure.

[Create an Issue](https://github.com/Adetaki/Iskorka/issues/new)

Do not attach private keys, tokens, passwords, or other secrets.

## Contributing

Suggestions and fixes are welcome. For major changes, open an Issue first so the idea can be discussed and duplicate work can be avoided. Before submitting a Pull Request, make sure the project builds:

```bash
npm install
npm run build
```

Please follow the existing code style and do not commit secrets or personal information.

## License

The Iskorka source code is distributed under the **MIT License**. See [LICENSE](LICENSE) for the full text.

The project's license applies to the code under its terms. It does not grant rights to third-party music, artwork, trademarks, or service materials.

---

<div align="center">

**Iskorka** · Made by Adetaki

[GitHub](https://github.com/Adetaki/Iskorka) · [Releases](https://github.com/Adetaki/Iskorka/releases) · [Issues](https://github.com/Adetaki/Iskorka/issues)

</div>
