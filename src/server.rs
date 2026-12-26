//! Serves the story page and the report. Nothing here can reach the database.

use std::error::Error;
use std::net::Ipv4Addr;

use axum::Router;
use axum::body::Bytes;
use axum::http::header::CONTENT_TYPE;
use axum::routing::{MethodRouter, get};
use tokio::net::TcpListener;
use tokio::runtime::Runtime;

use crate::stats::Report;

/// Serves the report until the program is stopped.
pub fn serve(report: &Report, port: u16) -> Result<(), Box<dyn Error>> {
    let app = routes(serde_json::to_string(report)?);
    Runtime::new()?.block_on(async {
        // 0.0.0.0 means every network interface, so phones on the same network can connect.
        let listener = TcpListener::bind((Ipv4Addr::UNSPECIFIED, port))
            .await
            .map_err(|e| format!("cannot listen on port {port}: {e}"))?;
        println!("Open http://localhost:{port}");
        println!("On another device, use this computer's IP address instead of localhost");
        axum::serve(listener, app).await?;
        Ok(())
    })
}

/// `include_str!` and `include_bytes!` copy the web files into the program when it is compiled.
fn routes(report_json: String) -> Router {
    Router::new()
        .route(
            "/",
            file(
                "text/html; charset=utf-8",
                include_str!("../web/index.html"),
            ),
        )
        .route(
            "/style.css",
            file("text/css; charset=utf-8", include_str!("../web/style.css")),
        )
        .route(
            "/story.js",
            file(
                "text/javascript; charset=utf-8",
                include_str!("../web/story.js"),
            ),
        )
        .route(
            "/fonts/google-sans-flex.woff2",
            file(
                "font/woff2",
                include_bytes!("../web/fonts/google-sans-flex.woff2").as_slice(),
            ),
        )
        .route("/report.json", file("application/json", report_json))
}

/// Answers GET requests with the same content every time.
fn file(content_type: &'static str, body: impl Into<Bytes>) -> MethodRouter {
    get(([(CONTENT_TYPE, content_type)], body.into()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpStream;

    /// Sends one request to a running server and returns the whole response.
    fn send(port: u16, method: &str, path: &str) -> String {
        let mut stream = TcpStream::connect((Ipv4Addr::LOCALHOST, port)).unwrap();
        write!(
            stream,
            "{method} {path} HTTP/1.1\r\nHost: test\r\nConnection: close\r\n\r\n"
        )
        .unwrap();
        let mut response = Vec::new();
        stream.read_to_end(&mut response).unwrap();
        // The font is not text, so bytes that are not valid UTF-8 are replaced.
        String::from_utf8_lossy(&response).into_owned()
    }

    #[test]
    fn only_the_page_and_the_report_are_served() {
        let report = r#"{"username":"sam","total_plays":3}"#;
        let runtime = Runtime::new().unwrap();
        // Port 0 asks the system for any free port.
        let listener = runtime
            .block_on(TcpListener::bind((Ipv4Addr::LOCALHOST, 0)))
            .unwrap();
        let port = listener.local_addr().unwrap().port();
        let app = routes(report.to_string());
        runtime.spawn(async { axum::serve(listener, app).await });

        for (path, content_type, content) in [
            ("/", "text/html", "<!doctype html>"),
            ("/style.css", "text/css", "@font-face"),
            ("/story.js", "text/javascript", "report.json"),
            ("/fonts/google-sans-flex.woff2", "font/woff2", "wOF2"),
            ("/report.json", "application/json", report),
        ] {
            let response = send(port, "GET", path);
            assert!(response.starts_with("HTTP/1.1 200"), "{path}: {response}");
            assert!(response.contains(&format!("content-type: {content_type}")));
            assert!(response.contains(content), "{path}: {response}");
        }
        assert!(send(port, "GET", "/snapshot.db").starts_with("HTTP/1.1 404"));
        assert!(send(port, "POST", "/report.json").starts_with("HTTP/1.1 405"));
    }
}
