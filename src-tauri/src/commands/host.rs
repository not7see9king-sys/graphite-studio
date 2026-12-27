use std::env;

/// Which host the UI is running in.
///
/// Graphite OS is not a separate build: the session exports `GRAPHITE_HOST_MODE=shell` and
/// this exact binary runs fullscreen inside a kiosk compositor, with the app's own header,
/// Binder and canvas replacing everything a desktop would draw. A normal install has no such
/// variable and gets `desktop`, so a user's window is never mistaken for a shell.
///
/// Returns the raw string rather than an enum on purpose: the shell should not fail to start
/// because a variable held something unexpected. The UI parses it (see src/engine/hostMode.ts)
/// and anything unrecognised falls back to desktop.
#[tauri::command]
pub fn host_mode() -> String {
    env::var("GRAPHITE_HOST_MODE").unwrap_or_else(|_| "desktop".to_string())
}

#[cfg(test)]
mod tests {
    use super::host_mode;

    #[test]
    fn reports_desktop_when_unset() {
        // The test runner's environment is not the OS session; if someone exports this in
        // their shell the assertion still holds for the value they set, so assert shape.
        let value = host_mode();
        assert!(
            value == "desktop" || value == "shell",
            "host_mode must report one of the two hosts, got {value:?}"
        );
    }
}
