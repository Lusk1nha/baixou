// Prevents an extra console window on Windows in release. Do not remove.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::Write as _;
use std::process::ExitCode;

fn main() -> ExitCode {
    match baixou_lib::run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            // Logging is not set up yet, so this is the one place that writes to stderr directly.
            let _ = writeln!(std::io::stderr(), "baixou failed: {error}");
            ExitCode::FAILURE
        }
    }
}
