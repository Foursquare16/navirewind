//! Serves the story page and the report. Nothing here can reach the database.

use std::error::Error;
use std::net::Ipv4Addr;

use axum::Router;
use axum::http::header::CONTENT_TYPE;
use axum::routing::get;
use tokio::net::TcpListener;
use tokio::runtime::Runtime;
use tokio::signal::unix::{SignalKind, signal};

use crate::stats::Report;
use crate::web;

/// Serves the report until Ctrl+C or a stop signal.
pub fn serve(report: &Report, port: u16) -> Result<(), Box<dyn Error>> {
    let app = routes(report)?;
    Runtime::new()?.block_on(async {
        // 0.0.0.0 means every network interface, so phones on the same network can connect.
        let listener = TcpListener::bind((Ipv4Addr::UNSPECIFIED, port))
            .await
            .map_err(|e| format!("cannot listen on port {port}: {e}"))?;
        // The main process of a container ignores these signals unless it handles them itself,
        // and Docker would then wait ten seconds before killing it.
        for kind in [SignalKind::interrupt(), SignalKind::terminate()] {
            let mut stop = signal(kind)?;
            tokio::spawn(async move {
                stop.recv().await;
                // Nothing is ever written while serving, so there is nothing to finish first.
                std::process::exit(0);
            });
        }
        println!("Open http://localhost:{port}");
        println!("On another device, use this computer's IP address instead of localhost");
        axum::serve(listener, app).await?;
        Ok(())
    })
}

fn routes(report: &Report) -> serde_json::Result<Router> {
    let report_json = serde_json::to_string(report)?;
    let mut app = Router::new().route(
        "/report.json",
        get(([(CONTENT_TYPE, "application/json")], report_json)),
    );
    for file in &web::FILES {
        let url = match file.path {
            "index.html" => "/".to_string(),
            path => format!("/{path}"),
        };
        app = app.route(
            &url,
            get(([(CONTENT_TYPE, file.content_type)], file.content)),
        );
    }
    Ok(app)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::demo;
    use crate::export::export;
    use std::fs;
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

    /// Starts a server on any free port. It stops when the returned runtime is dropped.
    fn start(report: &Report) -> (Runtime, u16) {
        let runtime = Runtime::new().unwrap();
        // Port 0 asks the system for any free port.
        let listener = runtime
            .block_on(TcpListener::bind((Ipv4Addr::LOCALHOST, 0)))
            .unwrap();
        let port = listener.local_addr().unwrap().port();
        let app = routes(report).unwrap();
        runtime.spawn(async { axum::serve(listener, app).await });
        (runtime, port)
    }

    #[test]
    fn only_the_page_and_the_report_are_served() {
        let (_runtime, port) = start(&demo::report());

        for (path, content_type, content) in [
            ("/", "text/html", "<!doctype html>"),
            ("/style.css", "text/css", "@font-face"),
            ("/slides.css", "text/css", "#intro"),
            ("/story.js", "text/javascript", "report.json"),
            ("/controls.js", "text/javascript", "startStory"),
            ("/card.js", "text/javascript", "showCard"),
            ("/fill.js", "text/javascript", "fillSlides"),
            ("/page.js", "text/javascript", "setText"),
            ("/paths.js", "text/javascript", "makeTapes"),
            ("/slides.js", "text/javascript", "makeSlides"),
            ("/sound.js", "text/javascript", "AudioContext"),
            ("/tape.js", "text/javascript", "makeTape"),
            ("/fonts/google-sans-flex.woff2", "font/woff2", "wOF2"),
            ("/fonts/OFL.txt", "text/plain", "SIL OPEN FONT LICENSE"),
            ("/report.json", "application/json", "\"total_plays\":"),
        ] {
            let response = send(port, "GET", path);
            assert!(response.starts_with("HTTP/1.1 200"), "{path}: {response}");
            assert!(response.contains(&format!("content-type: {content_type}")));
            assert!(response.contains(content), "{path}: {response}");
        }
        assert!(send(port, "GET", "/snapshot.db").starts_with("HTTP/1.1 404"));
        assert!(send(port, "POST", "/report.json").starts_with("HTTP/1.1 405"));
    }

    #[test]
    fn an_export_has_the_same_report_as_the_demo_server() {
        let folder = std::env::temp_dir().join(format!("navirewind same {}", std::process::id()));
        export(&demo::report(), folder.to_str().unwrap()).unwrap();
        let (_runtime, port) = start(&demo::report());

        let response = send(port, "GET", "/report.json");
        let (_headers, served) = response.split_once("\r\n\r\n").unwrap();

        assert_eq!(
            fs::read_to_string(folder.join("report.json")).unwrap(),
            served
        );
        fs::remove_dir_all(&folder).unwrap();
    }
}
