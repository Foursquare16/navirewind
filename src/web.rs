//! The web files, copied into the program when it is compiled. `serve` and `export` share this list.

pub struct WebFile {
    /// Relative to the page, so it is both the URL path and the exported file name.
    pub path: &'static str,
    pub content_type: &'static str,
    pub content: &'static [u8],
}

pub const FILES: [WebFile; 14] = [
    WebFile {
        path: "index.html",
        content_type: "text/html; charset=utf-8",
        content: include_bytes!("../web/index.html"),
    },
    WebFile {
        path: "style.css",
        content_type: "text/css; charset=utf-8",
        content: include_bytes!("../web/style.css"),
    },
    WebFile {
        path: "slides.css",
        content_type: "text/css; charset=utf-8",
        content: include_bytes!("../web/slides.css"),
    },
    WebFile {
        path: "story.js",
        content_type: "text/javascript; charset=utf-8",
        content: include_bytes!("../web/story.js"),
    },
    WebFile {
        path: "controls.js",
        content_type: "text/javascript; charset=utf-8",
        content: include_bytes!("../web/controls.js"),
    },
    WebFile {
        path: "card.js",
        content_type: "text/javascript; charset=utf-8",
        content: include_bytes!("../web/card.js"),
    },
    WebFile {
        path: "fill.js",
        content_type: "text/javascript; charset=utf-8",
        content: include_bytes!("../web/fill.js"),
    },
    WebFile {
        path: "page.js",
        content_type: "text/javascript; charset=utf-8",
        content: include_bytes!("../web/page.js"),
    },
    WebFile {
        path: "paths.js",
        content_type: "text/javascript; charset=utf-8",
        content: include_bytes!("../web/paths.js"),
    },
    WebFile {
        path: "slides.js",
        content_type: "text/javascript; charset=utf-8",
        content: include_bytes!("../web/slides.js"),
    },
    WebFile {
        path: "sound.js",
        content_type: "text/javascript; charset=utf-8",
        content: include_bytes!("../web/sound.js"),
    },
    WebFile {
        path: "tape.js",
        content_type: "text/javascript; charset=utf-8",
        content: include_bytes!("../web/tape.js"),
    },
    WebFile {
        path: "fonts/google-sans-flex.woff2",
        content_type: "font/woff2",
        content: include_bytes!("../web/fonts/google-sans-flex.woff2"),
    },
    WebFile {
        path: "fonts/OFL.txt",
        content_type: "text/plain; charset=utf-8",
        content: include_bytes!("../web/fonts/OFL.txt"),
    },
];

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeSet;
    use std::fs;

    #[test]
    fn every_file_in_the_web_folder_is_included() {
        let mut found = BTreeSet::new();
        for folder in ["", "fonts/"] {
            for entry in fs::read_dir(format!("web/{folder}")).unwrap() {
                let entry = entry.unwrap();
                if entry.file_type().unwrap().is_file() {
                    found.insert(format!("{folder}{}", entry.file_name().display()));
                }
            }
        }

        let included = FILES.iter().map(|file| file.path.to_string()).collect();

        assert_eq!(found, included);
    }

    /// Safari before 16.4 rejects a whole script that has a lookbehind in a regular expression.
    /// The page would then never get past "Loading", and the README promises iOS 16.
    #[test]
    fn no_script_uses_a_lookbehind() {
        for file in FILES.iter().filter(|file| file.path.ends_with(".js")) {
            let script = std::str::from_utf8(file.content).unwrap();
            for lookbehind in ["(?<=", "(?<!"] {
                assert!(!script.contains(lookbehind), "{}", file.path);
            }
        }
    }
}
