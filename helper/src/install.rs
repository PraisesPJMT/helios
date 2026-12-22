//! Tells Firefox where the helper is. Everything goes in the person's own folders: no administrator is needed.

use crate::json::quote;
use crate::{EXTENSION_ID, NAME};
use std::env;
use std::fs;
use std::path::PathBuf;

pub fn home() -> PathBuf {
    let key = if cfg!(windows) { "USERPROFILE" } else { "HOME" };
    env::var_os(key).map(PathBuf::from).unwrap_or_default()
}

/// The person's Documents folder, where Helios suggests a "Helios" folder.
pub fn documents() -> PathBuf {
    let home = home();
    if cfg!(target_os = "linux") {
        // Named in the person's language on some systems, so read where the desktop keeps it.
        let config = env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).unwrap_or_else(|| home.join(".config"));
        if let Ok(text) = fs::read_to_string(config.join("user-dirs.dirs")) {
            for line in text.lines() {
                if let Some(value) = line.trim().strip_prefix("XDG_DOCUMENTS_DIR=") {
                    let value = value.trim_matches('"').replace("$HOME", home.to_str().unwrap_or(""));
                    // A desktop with no Documents folder points it at home itself.
                    if PathBuf::from(&value) != home && value.starts_with('/') {
                        return PathBuf::from(value);
                    }
                }
            }
        }
    }
    home.join("Documents")
}

/// Where the helper keeps itself, so the download can be deleted.
fn own_folder() -> PathBuf {
    if cfg!(windows) {
        env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(|| home().join("AppData").join("Local")).join("Helios")
    } else if cfg!(target_os = "macos") {
        home().join("Library/Application Support/Helios")
    } else {
        env::var_os("XDG_DATA_HOME").map(PathBuf::from).unwrap_or_else(|| home().join(".local/share")).join("helios")
    }
}

/// Where Firefox looks. On Linux, newer versions keep their files in ~/.config/mozilla and older ones in ~/.mozilla, so both.
fn manifest_folders() -> Vec<PathBuf> {
    if cfg!(windows) {
        vec![own_folder()]
    } else if cfg!(target_os = "macos") {
        vec![home().join("Library/Application Support/Mozilla/NativeMessagingHosts")]
    } else {
        let config = env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).unwrap_or_else(|| home().join(".config"));
        vec![home().join(".mozilla/native-messaging-hosts"), config.join("mozilla/native-messaging-hosts")]
    }
}

const REGISTRY: &str = r"HKCU\Software\Mozilla\NativeMessagingHosts\helios_helper";

fn program_name() -> &'static str {
    if cfg!(windows) { "helios-helper.exe" } else { "helios-helper" }
}

pub fn install() -> Result<String, String> {
    let fail = |what: &str, e: std::io::Error| format!("Could not {what}: {e}");
    let me = env::current_exe().map_err(|e| fail("find this program", e))?;
    let folder = own_folder();
    fs::create_dir_all(&folder).map_err(|e| fail("make its folder", e))?;
    let program = folder.join(program_name());
    if fs::canonicalize(&me).ok() != fs::canonicalize(&program).ok() {
        // Copied to a new name first, so a helper Firefox is running now is replaced in one step.
        let fresh = folder.join(format!("{}.new", program_name()));
        fs::copy(&me, &fresh).map_err(|e| fail("copy the helper", e))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&fresh, fs::Permissions::from_mode(0o755)).map_err(|e| fail("make it runnable", e))?;
        }
        fs::rename(&fresh, &program).map_err(|e| fail("put the helper in place", e))?;
    }

    let manifest = format!(
        "{{\n  \"name\": \"{NAME}\",\n  \"description\": \"Lets Helios keep its files in a folder you choose.\",\n  \"path\": {},\n  \"type\": \"stdio\",\n  \"allowed_extensions\": [\"{EXTENSION_ID}\"]\n}}\n",
        quote(program.to_str().ok_or("The helper's path is not text")?)
    );
    let mut file = PathBuf::new();
    for folder in manifest_folders() {
        fs::create_dir_all(&folder).map_err(|e| fail("make Firefox's folder for helpers", e))?;
        file = folder.join(format!("{NAME}.json"));
        fs::write(&file, &manifest).map_err(|e| fail("tell Firefox about the helper", e))?;
    }
    if cfg!(windows) {
        let done = std::process::Command::new("reg")
            .args(["add", REGISTRY, "/ve", "/t", "REG_SZ", "/d"])
            .arg(&file)
            .arg("/f")
            .status()
            .map_err(|e| fail("tell Firefox about the helper", e))?;
        if !done.success() {
            return Err("Could not tell Firefox about the helper: the registry said no.".into());
        }
    }
    Ok(format!("The Helios helper is installed in {}.\nGo back to Firefox: Helios finds it by itself.", folder.display()))
}

pub fn uninstall() -> Result<String, String> {
    for folder in manifest_folders() {
        let _ = fs::remove_file(folder.join(format!("{NAME}.json")));
    }
    if cfg!(windows) {
        let _ = std::process::Command::new("reg").args(["delete", REGISTRY, "/f"]).status();
    }
    // Windows does not let a running program remove itself; it is harmless left there.
    let _ = fs::remove_file(own_folder().join(program_name()));
    Ok("The Helios helper is removed. Your Helios folder and its files are still there.".into())
}

#[cfg(test)]
mod tests {
    #[test]
    #[cfg(target_os = "linux")]
    fn installs_for_firefox_in_home() {
        let home = std::env::temp_dir().join(format!("helios-helper-home-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&home);
        std::fs::create_dir_all(&home).unwrap();
        // Tests run side by side, and only this one changes the environment.
        std::env::set_var("HOME", &home);
        std::env::remove_var("XDG_DATA_HOME");
        std::env::remove_var("XDG_CONFIG_HOME");
        super::install().unwrap();
        let manifest = std::fs::read_to_string(home.join(".mozilla/native-messaging-hosts/helios_helper.json")).unwrap();
        assert_eq!(std::fs::read_to_string(home.join(".config/mozilla/native-messaging-hosts/helios_helper.json")).unwrap(), manifest);
        let parsed = crate::json::parse(&manifest).unwrap();
        let program = home.join(".local/share/helios/helios-helper");
        assert_eq!(parsed.str("path"), program.to_str());
        assert_eq!(parsed.str("type"), Some("stdio"));
        assert!(program.exists());
        super::uninstall().unwrap();
        assert!(!program.exists());
        assert!(!home.join(".config/mozilla/native-messaging-hosts/helios_helper.json").exists());
        std::fs::remove_dir_all(home).unwrap();
    }
}
