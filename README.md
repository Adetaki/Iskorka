<img width="1919" height="1031" alt="image" src="https://github.com/user-attachments/assets/2daf18ff-4a7f-4376-a244-b15ab0b4f210" />
(иллюстрация главной страницы Iskorka, кастомная тема)

# Iskorka

![Version](https://img.shields.io/badge/version-1.1.2-e11d48?style=flat-square)
![Platform](https://img.shields.io/badge/platform-Windows-18181b?style=flat-square)
![Tauri](https://img.shields.io/badge/Tauri-2.0-24c8db?style=flat-square&logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-backend-ea580c?style=flat-square&logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React-TypeScript-3b82f6?style=flat-square&logo=react&logoColor=white)
![Telegram](https://img.shields.io/badge/Telegram-@iskorkaPl-26A5E4?style=flat-square&logo=telegram&logoColor=white)
![Discord](https://img.shields.io/badge/Discord-Iskorka-5865F2?style=flat-square&logo=discord&logoColor=white)

Быстрый десктопный музыкальный плеер для Windows с локальной медиатекой, стримингом из SoundCloud, текстами песен, статистикой прослушиваний и кастомизируемым интерфейсом.

## Отказ от ответственности (Disclaimer)

Проект **Iskorka** является неофициальным клиентом и создан исключительно в образовательных и ознакомительных целях. Приложение не связано с SoundCloud, не одобрено и не поддерживается им. Весь аудиоконтент загружается напрямую с серверов сервиса, а все права на музыку и обложки принадлежат их законным правообладателям.


## Возможности

- **Локальная медиатека и SoundCloud** — воспроизведение треков с диска, поиск и стриминг музыки из SoundCloud, сохранение треков и лимит кэша.
- **Плейлисты, избранное и история** — удобная организация коллекции, история прослушиваний и статистика в профиле.
- **Эквалайзер и аудиодвижок** — встроенный эквалайзер, плавное управление воспроизведением и интеграция с системными медиа-клавишами (`Media Session`).
- **Тексты песен** — просмотр текстов треков прямо в плеере.
- **Гибкая кастомизация** — готовые темы оформления (*Искра*, *Кровавый закат*, *Кибер-неон*, *Ядовитый мох*, *Золотой вайб*, *Холодный лёд*), настройка своей палитры и режим полупрозрачного «жидкого стекла».
- **Автообновления** — проверка и установка новых версий напрямую из GitHub Releases с проверкой криптографической подписи.

## Технологический стек

- **Core / Desktop:** [Tauri 2](https://v2.tauri.app/) (Rust)
- **Frontend:** React, TypeScript, Vite
- **State Management:** Zustand
- **Аудио и метаданные:** Web Audio API + `lofty` (чтение тегов на стороне Rust)
- **Обновления:** `tauri-plugin-updater` + GitHub Releases

## Установка

Скачай актуальный установщик `iskorka_1.1.2_x64-setup.exe` со страницы [Releases](https://github.com/Adetaki/Iskorka/releases/latest) и запусти его. После установки плеер сможет обновляться автоматически.

## Локальная разработка и сборка

### Требования

- [Node.js](https://nodejs.org/) (LTS)
- [Rust & Cargo](https://rustup.rs/)
- Зависимости Tauri для Windows (WebView2 и MSVC Build Tools)
