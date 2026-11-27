/// Composition root of the desktop app. Commands, the scheduler and the tray arrive in later phases.
pub fn run() -> tauri::Result<()> {
    tauri::Builder::default().run(tauri::generate_context!())
}
