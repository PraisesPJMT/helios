//! The Helios helper. Firefox does not let extensions write to a folder, so Helios asks this small
//! program to read and write its files instead. It answers only Helios, and only inside the folder Helios names.

mod base64;
mod files;
mod install;
mod json;

use json::{quote, Json};
use std::io::{self, Read, Write};

pub const NAME: &str = "helios_helper";
pub const EXTENSION_ID: &str = "helios@praisespjmt";
const VERSION: &str = env!("CARGO_PKG_VERSION");

const HELP: &str = "The Helios helper lets Helios in Firefox keep its files in a folder you choose.

  helios-helper install     Set it up for Firefox (also what opening it does)
  helios-helper uninstall   Remove it. Your Helios folder stays
  helios-helper version     Say which version this is
";

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    // Firefox names the extension that started it. Anything else is a person.
    if args.iter().any(|a| a == EXTENSION_ID) {
        return serve();
    }
    let result = match args.first().map(String::as_str) {
        None | Some("install") => install::install(),
        Some("uninstall") => install::uninstall(),
        Some("version" | "--version" | "-V") => Ok(VERSION.to_string()),
        Some(_) => Ok(HELP.trim_end().to_string()),
    };
    let failed = result.is_err();
    match result {
        Ok(text) => println!("{text}"),
        Err(text) => eprintln!("{text}"),
    }
    // Opened by a double click on Windows, the window would close before it could be read.
    if args.is_empty() && cfg!(windows) {
        println!("\nPress Enter to close this window.");
        let _ = io::stdin().read_line(&mut String::new());
    }
    std::process::exit(if failed { 1 } else { 0 });
}

/// Each message is its length in four bytes, in this computer's order, then that much JSON.
fn read_message(input: &mut impl Read) -> Option<Vec<u8>> {
    let mut size = [0u8; 4];
    input.read_exact(&mut size).ok()?;
    let mut body = vec![0u8; u32::from_ne_bytes(size) as usize];
    input.read_exact(&mut body).ok()?;
    Some(body)
}

fn write_message(output: &mut impl Write, text: &str) -> io::Result<()> {
    output.write_all(&(text.len() as u32).to_ne_bytes())?;
    output.write_all(text.as_bytes())?;
    output.flush()
}

fn answer(message: &Json) -> Result<String, files::Problem> {
    match message.str("op").unwrap_or("") {
        "hello" => Ok(format!(
            r#"{{"version":{},"home":{},"documents":{},"separator":{}}}"#,
            quote(VERSION),
            quote(&install::home().to_string_lossy()),
            quote(&install::documents().to_string_lossy()),
            quote(&std::path::MAIN_SEPARATOR.to_string())
        )),
        "list" => files::list(message),
        "stat" => files::stat(message),
        "read" => files::read(message),
        "write" => files::write(message),
        "remove" => files::remove(message),
        "mkdir" => files::make_dir(message),
        "open" => files::open(message),
        other => Err(files::Problem::new("NotSupportedError", format!("This helper does not know \"{other}\". A newer one may."))),
    }
}

fn serve() {
    let mut input = io::stdin().lock();
    let mut output = io::stdout().lock();
    while let Some(body) = read_message(&mut input) {
        let parsed = std::str::from_utf8(&body).map_err(|e| e.to_string()).and_then(json::parse);
        let (id, result) = match &parsed {
            Ok(message) => (message.num("id").unwrap_or(0.0), answer(message)),
            Err(e) => (0.0, Err(files::Problem::new("SyntaxError", e.clone()))),
        };
        let text = match result {
            Ok(value) => format!(r#"{{"id":{id},"ok":{value}}}"#),
            Err(p) => format!(r#"{{"id":{id},"error":{{"name":{},"message":{}}}}}"#, quote(p.name), quote(&p.message)),
        };
        if write_message(&mut output, &text).is_err() {
            break;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frames_messages() {
        let mut buffer = Vec::new();
        write_message(&mut buffer, r#"{"a":1}"#).unwrap();
        assert_eq!(&buffer[..4], &7u32.to_ne_bytes());
        assert_eq!(read_message(&mut buffer.as_slice()).unwrap(), br#"{"a":1}"#);
        assert!(read_message(&mut &buffer[..5]).is_none());
    }

    #[test]
    fn says_what_it_does_not_know() {
        let p = answer(&json::parse(r#"{"op":"format the disk"}"#).unwrap()).unwrap_err();
        assert_eq!(p.name, "NotSupportedError");
    }
}
