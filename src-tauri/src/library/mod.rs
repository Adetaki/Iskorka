pub mod scanner;
pub mod storage;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Track {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration: u64,
    pub source: String, // "local" | "offline" | "soundcloud" | "youtube"
    pub file_path: Option<String>,
    pub stream_url: Option<String>,
    pub artwork_url: Option<String>,
    #[serde(default)]
    pub genre: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Playlist {
    pub id: String,
    pub name: String,
    pub track_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AppData {
    pub folders: Vec<String>,
    pub offline_tracks: Vec<Track>,
    pub favorites: Vec<String>,
    #[serde(default)]
    pub playlists: Vec<Playlist>,
    #[serde(default)]
    pub history_seeds: Vec<String>, // ID треков и теги для "Моей волны"
}
