//! What Helios may do in its folder. Every path is checked to stay inside the folder Helios chose.

use crate::base64;
use crate::json::{quote, Json};
use std::fs;
use std::io::{ErrorKind, Read, Seek, SeekFrom, Write};
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;

/// A message from the helper may be 1 MB at most, so files are read in parts of this size (base64 adds a third).
pub const PART: usize = 512 * 1024;
/// Files Helios is writing start with this, so a half-written one is never listed.
const TEMP: &str = ".helios-";

pub struct Problem {
    /// Named as browsers name file errors, so Helios handles them the same way in Chrome and Firefox.
    pub name: &'static str,
    pub message: String,
}

impl Problem {
    pub fn new(name: &'static str, message: impl Into<String>) -> Self {
        Problem { name, message: message.into() }
    }
}

impl From<std::io::Error> for Problem {
    fn from(e: std::io::Error) -> Self {
        let name = match e.kind() {
            ErrorKind::NotFound => "NotFoundError",
            ErrorKind::PermissionDenied => "NotAllowedError",
            ErrorKind::AlreadyExists => "InvalidModificationError",
            _ => "UnknownError",
        };
        Problem::new(name, e.to_string())
    }
}

type Answer = Result<String, Problem>;

/// The folder itself: a whole path, such as /home/ada/Documents/Helios.
fn root(message: &Json) -> Result<PathBuf, Problem> {
    let root = PathBuf::from(message.str("root").ok_or_else(|| Problem::new("TypeError", "No folder was given"))?);
    if !root.is_absolute() || root.components().any(|c| matches!(c, Component::ParentDir | Component::CurDir)) {
        return Err(Problem::new("TypeError", "The folder must be a whole path"));
    }
    Ok(root)
}

/// A path inside the folder, written with "/" whatever the system. Nothing may lead out of it.
pub fn inside(root: &Path, path: &str) -> Result<PathBuf, Problem> {
    let mut out = root.to_path_buf();
    if path.is_empty() {
        return Ok(out);
    }
    for part in path.split('/') {
        let bad = part.is_empty()
            || part == "."
            || part == ".."
            || part.contains(['\\', ':', '\0'])
            || part.starts_with(TEMP);
        if bad {
            return Err(Problem::new("TypeError", format!("{path} is not a name Helios uses")));
        }
        out.push(part);
    }
    Ok(out)
}

fn target(message: &Json) -> Result<PathBuf, Problem> {
    inside(&root(message)?, message.str("path").unwrap_or(""))
}

fn millis(meta: &fs::Metadata) -> u64 {
    meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as u64)
}

fn describe(meta: &fs::Metadata) -> String {
    let kind = if meta.is_dir() { "directory" } else { "file" };
    format!(r#""kind":"{kind}","size":{},"modified":{}"#, meta.len(), millis(meta))
}

pub fn list(message: &Json) -> Answer {
    let dir = target(message)?;
    let mut entries = Vec::new();
    for entry in fs::read_dir(&dir)? {
        let entry = entry?;
        let Ok(name) = entry.file_name().into_string() else { continue };
        if name.starts_with(TEMP) {
            continue;
        }
        // A link is followed, as the file it points to is what a person sees.
        let Ok(meta) = fs::metadata(entry.path()) else { continue };
        if meta.is_dir() || meta.is_file() {
            entries.push(format!(r#"{{"name":{},{}}}"#, quote(&name), describe(&meta)));
        }
    }
    Ok(format!(r#"{{"entries":[{}]}}"#, entries.join(",")))
}

pub fn stat(message: &Json) -> Answer {
    let meta = fs::metadata(target(message)?)?;
    Ok(format!("{{{}}}", describe(&meta)))
}

pub fn read(message: &Json) -> Answer {
    let path = target(message)?;
    let mut file = fs::File::open(&path)?;
    let meta = file.metadata()?;
    if meta.is_dir() {
        return Err(Problem::new("TypeMismatchError", "That is a folder"));
    }
    let offset = message.num("offset").unwrap_or(0.0).max(0.0) as u64;
    file.seek(SeekFrom::Start(offset))?;
    let mut part = Vec::with_capacity(PART);
    file.take(PART as u64).read_to_end(&mut part)?;
    let end = offset + part.len() as u64 >= meta.len();
    Ok(format!(r#"{{"data":"{}",{},"end":{end}}}"#, base64::encode(&part), describe(&meta)))
}

/// Written beside the file first, then put in its place, so a file is never left half written.
pub fn write(message: &Json) -> Answer {
    let path = target(message)?;
    let data = base64::decode(message.str("data").unwrap_or(""))
        .map_err(|e| Problem::new("TypeError", e))?;
    let name = path.file_name().and_then(|n| n.to_str()).ok_or_else(|| Problem::new("TypeError", "No file name"))?;
    if path.is_dir() {
        return Err(Problem::new("TypeMismatchError", "That is a folder"));
    }
    let temp = path.with_file_name(format!("{TEMP}{}-{name}", std::process::id()));
    let result = (|| {
        let mut file = fs::File::create(&temp)?;
        file.write_all(&data)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temp, &path)
    })();
    if let Err(e) = result {
        let _ = fs::remove_file(&temp);
        return Err(e.into());
    }
    Ok(format!("{{{}}}", describe(&fs::metadata(&path)?)))
}

/// Files only: Helios never removes a folder.
pub fn remove(message: &Json) -> Answer {
    let path = target(message)?;
    if fs::metadata(&path)?.is_dir() {
        return Err(Problem::new("InvalidModificationError", "Helios does not remove folders"));
    }
    fs::remove_file(path)?;
    Ok("{}".into())
}

pub fn make_dir(message: &Json) -> Answer {
    let path = target(message)?;
    fs::create_dir_all(&path)?;
    if !fs::metadata(&path)?.is_dir() {
        return Err(Problem::new("TypeMismatchError", "A file has that name"));
    }
    Ok("{}".into())
}

/// Opens the folder in the system's file manager.
pub fn open(message: &Json) -> Answer {
    let path = target(message)?;
    if !path.is_dir() {
        return Err(Problem::new("NotFoundError", "The folder is not there"));
    }
    let program = if cfg!(windows) { "explorer" } else if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
    std::process::Command::new(program)
        .arg(&path)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()?;
    Ok("{}".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::json::parse;

    fn ask(op: fn(&Json) -> Answer, root: &Path, rest: &str) -> Result<Json, String> {
        let message = parse(&format!(r#"{{"root":{}{rest}}}"#, quote(root.to_str().unwrap()))).unwrap();
        op(&message).map(|a| parse(&a).unwrap()).map_err(|p| p.name.to_string())
    }

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("helios-helper-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn stays_inside_the_folder() {
        let root = Path::new(if cfg!(windows) { "C:\\h" } else { "/h" });
        assert!(inside(root, "notes/a.md").is_ok());
        for bad in ["../x", "notes/../../x", "/etc/passwd", "a//b", "a\\..\\b", "C:x", "./a", "notes/.helios-1-a.md"] {
            assert!(inside(root, bad).is_err(), "{bad}");
        }
        assert_eq!(ask(list, Path::new("relative"), "").unwrap_err(), "TypeError");
    }

    #[test]
    fn writes_reads_lists_and_removes() {
        let root = scratch("files");
        ask(make_dir, &root, r#","path":"notes/images""#).unwrap();
        let text = "# Hello é\n";
        let w = ask(write, &root, &format!(r#","path":"notes/Hello.md","data":"{}""#, base64::encode(text.as_bytes()))).unwrap();
        assert_eq!(w.num("size"), Some(text.len() as f64));
        assert!(w.num("modified").unwrap() > 0.0);

        let l = ask(list, &root, r#","path":"notes""#).unwrap();
        let Some(Json::Arr(entries)) = l.get("entries") else { panic!() };
        let mut names: Vec<_> = entries.iter().map(|e| (e.str("name").unwrap().to_string(), e.str("kind").unwrap().to_string())).collect();
        names.sort();
        assert_eq!(names, [("Hello.md".into(), "file".into()), ("images".into(), "directory".into())]);

        let r = ask(read, &root, r#","path":"notes/Hello.md""#).unwrap();
        assert_eq!(base64::decode(r.str("data").unwrap()).unwrap(), text.as_bytes());
        assert_eq!(r.get("end"), Some(&Json::Bool(true)));

        assert_eq!(ask(remove, &root, r#","path":"notes/images""#).unwrap_err(), "InvalidModificationError");
        ask(remove, &root, r#","path":"notes/Hello.md""#).unwrap();
        assert_eq!(ask(stat, &root, r#","path":"notes/Hello.md""#).unwrap_err(), "NotFoundError");
        assert_eq!(ask(remove, &root, r#","path":"notes/Hello.md""#).unwrap_err(), "NotFoundError");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn reads_a_large_file_in_parts() {
        let root = scratch("large");
        let data: Vec<u8> = (0..PART * 2 + 10).map(|i| (i % 251) as u8).collect();
        fs::write(root.join("big.bin"), &data).unwrap();
        let mut got = Vec::new();
        loop {
            let r = ask(read, &root, &format!(r#","path":"big.bin","offset":{}"#, got.len())).unwrap();
            let part = base64::decode(r.str("data").unwrap()).unwrap();
            // Each answer stays under Firefox's 1 MB.
            assert!(r.str("data").unwrap().len() < 1_000_000);
            got.extend(part);
            if r.get("end") == Some(&Json::Bool(true)) {
                break;
            }
        }
        assert_eq!(got, data);
        fs::remove_dir_all(root).unwrap();
    }
}
