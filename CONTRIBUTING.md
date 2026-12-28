# Contributing

You need Rust 1.89 or later and a C compiler, because SQLite is compiled into the program.

```bash
cargo run -- demo
```

```bash
DB_PATH=snapshot.db ND_USER=your-username cargo run -- serve --year 2026
```

Before a commit:

```bash
cargo test
```

```bash
cargo clippy --all-targets -- -D warnings
```

```bash
cargo fmt --check
```

The browser tests play the demo in Chromium and in WebKit, the engine of Safari. They need Node.js 20 or later. Set
them up once:

```bash
cd tests/web && npm ci && npx playwright install chromium webkit
```

Then run them in `tests/web`:

```bash
npx playwright test
```

Playwright's WebKit is made for Ubuntu and Debian. If it does not start on your Linux, add `--project=chromium`.

All tests use made-up data only.
