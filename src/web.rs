//! The web files, copied into the program when it is compiled. `serve` and `export` share this list.

pub struct WebFile {
    /// Relative to the page, so it is both the URL path and the exported file name.
    pub path: &'static str,
    pub content_type: &'static str,
    pub content: &'static [u8],
}

pub const FILES: [WebFile; 5] = [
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
        path: "story.js",
        content_type: "text/javascript; charset=utf-8",
        content: include_bytes!("../web/story.js"),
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
