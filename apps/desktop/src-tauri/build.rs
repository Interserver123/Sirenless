fn main() {
    // Re-embed the Windows exe icon whenever the icon files change (otherwise cargo can keep a stale resource).
    println!("cargo:rerun-if-changed=icons");
    println!("cargo:rerun-if-changed=tauri.conf.json");
    tauri_build::build()
}
