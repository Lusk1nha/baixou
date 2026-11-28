//! An AppImage is not installed, so the desktop (GNOME above all, on Wayland) has no `.desktop` file to take the dock
//! and alt-tab icon from and shows a generic one. When it runs from an AppImage the app writes its own entry and icon
//! under `~/.local/share` (again if the file was moved, so `Exec` follows it). The `.deb`, the `.rpm` and the AUR package
//! install theirs: nothing is written then. Nothing here is fatal.

use std::{
    env, fs, io,
    path::{Path, PathBuf},
};

const ICON: &[u8] = include_bytes!("../icons/128x128.png");

/// Registers the running AppImage with the desktop; does nothing for any other way of running.
pub fn install_for_appimage() {
    let Some(appimage) = env::var_os("APPIMAGE").map(PathBuf::from) else {
        return;
    };
    let Some(data_home) = data_home() else {
        return;
    };
    match entry(&appimage) {
        Some(entry) => {
            if let Err(e) = write(&data_home, &entry) {
                tracing::warn!(error = %e, "could not register the desktop entry");
            }
        }
        None => tracing::warn!("the AppImage path has characters a desktop entry cannot carry"),
    }
}

fn data_home() -> Option<PathBuf> {
    env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .or_else(|| env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share")))
}

fn write(data_home: &Path, entry: &str) -> io::Result<()> {
    write_if_changed(
        &data_home.join("applications/baixou.desktop"),
        entry.as_bytes(),
    )?;
    write_if_changed(
        &data_home.join("icons/hicolor/128x128/apps/baixou.png"),
        ICON,
    )
}

fn write_if_changed(path: &Path, content: &[u8]) -> io::Result<()> {
    if fs::read(path).is_ok_and(|old| old == content) {
        return Ok(());
    }
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    fs::write(path, content)
}

/// The entry's text. `StartupWMClass` is the program name the window reports (the binary is `baixou`), which is what
/// the file name matches on Wayland. `None` for a path whose characters need escaping in `Exec` (never seen in
/// practice); quoting the rest is enough.
fn entry(appimage: &Path) -> Option<String> {
    let path = appimage.to_str()?;
    if path
        .chars()
        .any(|c| matches!(c, '"' | '`' | '$' | '\\' | '%' | '\n'))
    {
        return None;
    }
    Some(format!(
        "[Desktop Entry]\nType=Application\nName=Baixou\nExec=\"{path}\"\nIcon=baixou\nTerminal=false\nCategories=Utility;\nStartupWMClass=baixou\n"
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exec_is_quoted_so_a_path_with_spaces_works() {
        let text = entry(Path::new("/home/ana/Meus Apps/Baixou.AppImage")).unwrap_or_default();
        assert!(text.contains("Exec=\"/home/ana/Meus Apps/Baixou.AppImage\"\n"));
        assert!(text.contains("Icon=baixou\n") && text.contains("StartupWMClass=baixou\n"));
    }

    #[test]
    fn a_path_that_needs_escaping_is_not_registered() {
        for bad in [
            "/a/b\"c.AppImage",
            "/a/$HOME.AppImage",
            "/a/50%.AppImage",
            "/a/b\\c",
        ] {
            assert!(entry(Path::new(bad)).is_none(), "{bad}");
        }
    }

    #[test]
    fn it_writes_once_and_follows_the_file_when_it_moves() {
        let dir = env::temp_dir().join(format!("baixou-entry-{}", kernel::new_id()));
        let desktop = dir.join("applications/baixou.desktop");
        let first = entry(Path::new("/old/Baixou.AppImage")).unwrap_or_default();
        write(&dir, &first).unwrap_or_else(|e| panic!("{e}"));
        assert_eq!(fs::read_to_string(&desktop).unwrap_or_default(), first);
        assert!(dir.join("icons/hicolor/128x128/apps/baixou.png").exists());

        let moved = entry(Path::new("/new/Baixou.AppImage")).unwrap_or_default();
        write(&dir, &moved).unwrap_or_else(|e| panic!("{e}"));
        assert_eq!(fs::read_to_string(&desktop).unwrap_or_default(), moved);
        let _ = fs::remove_dir_all(&dir);
    }
}
