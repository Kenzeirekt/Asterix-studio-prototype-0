// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;

#[derive(Serialize)]
struct TabletCapabilities {
    native_bridge: bool,
    pointer_events_fallback: bool,
    platform: &'static str,
}

#[tauri::command]
fn get_tablet_capabilities() -> TabletCapabilities {
    TabletCapabilities {
        native_bridge: false,
        pointer_events_fallback: true,
        platform: std::env::consts::OS,
    }
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_tablet_capabilities])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
