mod commands;

use commands::agent_bridge::{spawn_agent_bridge_server, AgentBridgeState};
use std::sync::Arc;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Apply user's persisted GPU acceleration preference before creating WebKitGTK/WebView2
    #[cfg(target_os = "linux")]
    {
        let gpu_mode = commands::local_bridges::load_saved_gpu_mode();
        match gpu_mode.as_str() {
            "gpu" => {
                // SAFETY: executed once at process startup before any worker threads spawn
                unsafe {
                    std::env::remove_var("WEBKIT_DISABLE_DMABUF_RENDERER");
                    std::env::remove_var("WEBKIT_DISABLE_COMPOSITING_MODE");
                    std::env::set_var("WEBKIT_FORCE_COMPOSITING_MODE", "1");
                }
            }
            "software" => {
                unsafe {
                    std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
                    std::env::set_var("WEBKIT_DISABLE_COMPOSITING_MODE", "1");
                    std::env::remove_var("WEBKIT_FORCE_COMPOSITING_MODE");
                }
            }
            _ => {}
        }
    }

    let bridge_state = Arc::new(AgentBridgeState::new());
    let bridge_for_setup = Arc::clone(&bridge_state);

    tauri::Builder::default()
        .manage(bridge_state)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(move |app| {
            spawn_agent_bridge_server(app.handle().clone(), Arc::clone(&bridge_for_setup));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::project_fs::read_text_file,
            commands::project_fs::read_file_bytes,
            commands::project_fs::write_text_file,
            commands::project_fs::write_absolute_file,
            commands::project_fs::write_absolute_bytes,
            commands::project_fs::list_project_files,
            commands::project_fs::list_directory_entries,
            commands::ai_proxy::stream_ai_completion,
            commands::webhook_bridge::dispatch_webhook,
            commands::secrets::get_secret,
            commands::secrets::set_secret,
            commands::code_sandbox::run_code,
            commands::web_render::render_page,
            commands::sculpt_ops::run_sculpt_op,
            commands::asset_vault::file_asset,
            commands::host::host_mode,
            commands::local_bridges::list_provider_models,
            commands::local_bridges::detect_local_environment,
            commands::local_bridges::import_github_cli_token,
            commands::local_bridges::start_openrouter_oauth,
            commands::local_bridges::start_google_oauth,
            commands::local_bridges::refresh_google_access_token,
            commands::local_bridges::fetch_web_page,
            commands::local_bridges::query_sqlite_readonly,
            commands::local_bridges::open_browser_window,
            commands::local_bridges::open_external_url,
            commands::local_bridges::read_hermes_memory,
            commands::local_bridges::append_hermes_memory,
            commands::local_bridges::list_system_fonts,
            commands::local_bridges::pick_native_folder,
            commands::local_bridges::pick_native_file,
            commands::local_bridges::save_native_file,
            commands::local_bridges::reveal_in_file_manager,
            commands::local_bridges::speak_text,
            commands::local_bridges::stop_speech,
            commands::local_bridges::send_os_notification,
            commands::local_bridges::voicestudio_status,
            commands::local_bridges::voicestudio_synthesize,
            commands::local_bridges::get_graphics_prefs,
            commands::local_bridges::set_graphics_prefs,
            commands::updater::download_and_install_update,
            commands::updater::relaunch_app,
            commands::agent_bridge::sync_agent_bridge_state,
            commands::agent_bridge::resolve_agent_bridge_response,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Graphite Studio");
}
