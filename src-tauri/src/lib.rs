mod commands;

use commands::agent_bridge::{spawn_agent_bridge_server, AgentBridgeState};
use std::sync::Arc;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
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
            commands::project_fs::list_project_files,
            commands::project_fs::list_directory_entries,
            commands::ai_proxy::stream_ai_completion,
            commands::webhook_bridge::dispatch_webhook,
            commands::secrets::get_secret,
            commands::secrets::set_secret,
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
            commands::agent_bridge::sync_agent_bridge_state,
            commands::agent_bridge::resolve_agent_bridge_response,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Graphite Studio");
}
