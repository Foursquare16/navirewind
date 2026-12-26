//! Runs the real program, because stopping on a signal cannot be tested from inside it.

use std::io::{BufRead, BufReader};
use std::process::{Command, Stdio};

#[test]
fn stop_signals_end_the_server_cleanly() {
    for signal in ["-TERM", "-INT"] {
        let mut server = Command::new(env!("CARGO_BIN_EXE_navirewind"))
            .arg("demo")
            .env("PORT", "0")
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        // The first line is printed once the server is listening.
        let mut output = BufReader::new(server.stdout.take().unwrap());
        output.read_line(&mut String::new()).unwrap();

        let id = server.id().to_string();
        assert!(
            Command::new("kill")
                .args([signal, &id])
                .status()
                .unwrap()
                .success()
        );

        // A program killed by the signal itself has no exit code, so this would fail.
        assert_eq!(server.wait().unwrap().code(), Some(0), "{signal}");
    }
}
