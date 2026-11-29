// Prevents an extra console window on Windows in release. Do not remove.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::Write as _;
use std::process::ExitCode;

fn main() -> ExitCode {
    #[cfg(target_os = "linux")]
    renderer::pick();
    match baixou_lib::run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            // Logging is not set up yet, so this is the one place that writes to stderr directly.
            let _ = writeln!(std::io::stderr(), "baixou failed: {error}");
            ExitCode::FAILURE
        }
    }
}

/// WebKitGTK's DMA-BUF renderer on the NVIDIA driver costs five times the CPU per frame (much of it on the window's
/// main thread) and is the path the webview froze on, for good, in the owner's 0.4.0 (D32). WebKit reads the switch only from the environment, and
/// setting a variable in a running process is `unsafe`, so the app restarts itself in place (`exec`, same process)
/// with it set. A value the person set themselves is left alone.
#[cfg(target_os = "linux")]
mod renderer {
    use std::io::Write as _;
    use std::os::unix::process::CommandExt as _;
    use std::{env, path::Path, process::Command};

    const SWITCH: &str = "WEBKIT_DISABLE_DMABUF_RENDERER";

    pub fn pick() {
        if !needs_restart(env::var_os(SWITCH).is_some(), nvidia_driver()) {
            return;
        }
        let Ok(exe) = env::current_exe() else { return };
        let mut args = env::args_os();
        let mut command = Command::new(exe);
        if let Some(arg0) = args.next() {
            command.arg0(arg0);
        }
        // Only returns on failure; then the app simply starts with WebKit's default renderer.
        let error = command.args(args).env(SWITCH, "1").exec();
        let _ = writeln!(
            std::io::stderr(),
            "baixou: kept the default renderer: {error}"
        );
    }

    /// The proprietary NVIDIA driver (and its open kernel modules) publish this file; nouveau does not.
    fn nvidia_driver() -> bool {
        Path::new("/proc/driver/nvidia/version").exists()
    }

    pub(super) fn needs_restart(already_set: bool, nvidia: bool) -> bool {
        nvidia && !already_set
    }

    #[cfg(test)]
    mod tests {
        use super::needs_restart;

        #[test]
        fn restarts_once_and_only_on_nvidia() {
            assert!(needs_restart(false, true));
            // after the restart the variable is set, so it never loops; a person's own value wins
            assert!(!needs_restart(true, true));
            assert!(!needs_restart(false, false));
        }
    }
}
