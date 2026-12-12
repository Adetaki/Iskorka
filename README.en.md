<img width="1919" height="1031" alt="image" src="https://github.com/user-attachments/assets/2daf18ff-4a7f-4376-a244-b15ab0b4f210" />
(Illustration of the Iskorka main page, custom theme)

# Iskorka

![Version](https://img.shields.io/badge/version-1.1.2-e11d48?style=flat-square)
![Platform](https://img.shields.io/badge/platform-Windows-18181b?style=flat-square)
![Tauri](https://img.shields.io/badge/Tauri-2.0-24c8db?style=flat-square&logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-backend-ea580c?style=flat-square&logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React-TypeScript-3b82f6?style=flat-square&logo=react&logoColor=white)
![Telegram](https://img.shields.io/badge/Telegram-@iskorkaPl-26A5E4?style=flat-square&logo=telegram&logoColor=white)
![Discord](https://img.shields.io/badge/Discord-Iskorka-5865F2?style=flat-square&logo=discord&logoColor=white)

A fast desktop music player for Windows featuring a local media library, SoundCloud streaming, song lyrics, listening statistics, and a customizable interface.

## Disclaimer

The **Iskorka** project is an unofficial client created solely for educational and informational purposes. This application is not affiliated with, endorsed by, or supported by SoundCloud. All audio content is loaded directly from the service's servers, and all rights to the music and cover art belong to their respective legal owners.

## Features

- **Local Media Library & SoundCloud** — Play tracks from your local drive, search for and stream music from SoundCloud, save tracks, and manage cache limits.
- **Playlists, Favorites & History** — Easily organize your collection, view your listening history, and check your statistics in your profile. - **Equalizer and Audio Engine** — built-in equalizer, smooth playback control, and integration with system media keys (`Media Session`).
- **Lyrics** — view track lyrics directly within the player.
- **Flexible Customization** — pre-built themes (*Spark*, *Blood Sunset*, *Cyber-Neon*, *Toxic Moss*, *Golden Vibe*, *Cold Ice*), custom color palette configuration, and a translucent "liquid glass" mode.
- **Auto-updates** — automatic checks for and installation of new versions directly from GitHub Releases, with cryptographic signature verification.

## Tech Stack

- **Core / Desktop:** [Tauri 2](https://v2.tauri.app/) (Rust)
- **Frontend:** React, TypeScript, Vite
- **State Management:** Zustand
- **Audio and Metadata:** Web Audio API + `lofty` (tag reading on the Rust side)
- **Updates:** `tauri-plugin-updater` + GitHub Releases

## Installation

Download the latest installer, `iskorka_1.1.2_x64-setup.exe`, from the [Releases](https://github.com/Adetaki/Iskorka/releases/latest) page and run it. Once installed, the player will be able to update itself automatically.

## Local Development and Building

### Requirements

- [Node.js](https://nodejs.org/) (LTS)
- [Rust & Cargo](https://rustup.rs/)
- Tauri dependencies for Windows (WebView2 and MSVC Build Tools)
