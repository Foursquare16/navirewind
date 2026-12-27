//! Writes the story page and the report as plain files for any static web host.

use std::error::Error;
use std::fs;
use std::path::Path;

use crate::stats::Report;
use crate::web;

/// Overwrites files with the same names and leaves everything else in the folder alone.
pub fn export(report: &Report, folder: &str) -> Result<(), Box<dyn Error>> {
    // An empty path would mean the current folder, for example after a mistyped shell variable.
    if folder.is_empty() {
        return Err("the export folder is empty; use --out <DIR>".into());
    }
    let report_json = serde_json::to_string(report)?;

    for file in &web::FILES {
        write_file(folder, file.path, file.content)?;
    }
    write_file(folder, "report.json", report_json.as_bytes())
}

/// Writes one file, creating the folders above it if needed.
fn write_file(folder: &str, name: &str, content: &[u8]) -> Result<(), Box<dyn Error>> {
    let path = Path::new(folder).join(name);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("cannot create folder {}: {e}", parent.display()))?;
    }
    fs::write(&path, content).map_err(|e| format!("cannot write {}: {e}", path.display()))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::demo;

    #[test]
    fn writes_only_its_own_files() {
        let folder = std::env::temp_dir().join(format!("navirewind export {}", std::process::id()));
        let path = folder.to_str().unwrap();
        fs::create_dir(&folder).unwrap();
        fs::write(folder.join("notes.txt"), "keep me").unwrap();
        fs::write(folder.join("index.html"), "an older export").unwrap();

        export(&demo::report(), path).unwrap();

        let mut names = Vec::new();
        for folder in [folder.clone(), folder.join("fonts")] {
            for entry in fs::read_dir(folder).unwrap() {
                names.push(entry.unwrap().file_name().into_string().unwrap());
            }
        }
        names.sort();
        assert_eq!(
            names,
            [
                "OFL.txt",
                "card.js",
                "controls.js",
                "fill.js",
                "fonts",
                "google-sans-flex.woff2",
                "index.html",
                "notes.txt",
                "page.js",
                "paths.js",
                "report.json",
                "slides.css",
                "slides.js",
                "sound.js",
                "story.js",
                "style.css",
                "tape.js",
            ]
        );
        for file in &web::FILES {
            assert_eq!(fs::read(folder.join(file.path)).unwrap(), file.content);
        }
        let notes = folder.join("notes.txt");
        assert_eq!(fs::read_to_string(&notes).unwrap(), "keep me");

        // A file cannot be used as the folder.
        assert!(export(&demo::report(), notes.to_str().unwrap()).is_err());
        assert_eq!(fs::read_to_string(&notes).unwrap(), "keep me");
        assert!(export(&demo::report(), "").is_err());

        fs::remove_dir_all(&folder).unwrap();
    }
}
