# navirewind

A year in review for your own [Navidrome](https://www.navidrome.org) music server.

navirewind reads a copy of your Navidrome database and shows your year as an animated story, told by a cassette player
and a lot of loose tape: listening time, top songs, artists, albums and genres, your busiest day, your longest streak
and the hours you listen. It is one small program with no Navidrome plugin, no account and no outside services.

![The demo story: a cassette player shows the listening time, top songs, top albums and the share card](docs/story.gif)

*Made-up data from the built-in demo.*

## Quick start

You need git and Docker with Compose. This builds the program and shows the demo, so no Navidrome is needed. The first
build takes a minute or two.

```bash
git clone https://github.com/Foursquare16/navirewind.git
```

```bash
cd navirewind
```

```bash
docker compose up
```

Open <http://localhost:4600>. Press Ctrl+C to stop.

Only this computer can open it. To see the demo on your phone, start it with
`LISTEN=0.0.0.0:4600 docker compose up` and open `http://<the computer's IP address>:4600`.

## Watch the story

The story starts with a choice: with or without sound. The slides then move on by themselves.

| To | Phone or mouse | Keyboard |
|---|---|---|
| Go to the next slide | Tap the right side | Right arrow |
| Go back, or replay the first slide | Tap the left side | Left arrow |
| Pause | Hold | Space |
| Mute | Tap the speaker | Tab to the speaker, then Enter |

All sounds are made in the browser, so there are no audio files and none of your music is played. An iPhone in silent
mode mutes them too.

The last slide has a "Save as image" button. It makes one tall picture of your minutes, top artists and top songs to
share: hold it to save it on a phone, or press Download on a computer.

If your device is set to reduce motion, the slides stand still and wait for you.

## Use your own data

You need Navidrome 0.59.0 or later, because older versions do not record when each song was played.

### 1. Make a snapshot

A snapshot is a safe copy of the database. Do not use `cp` on a running Navidrome: recent plays can still be in a
second file, `navidrome.db-wal`, and the copy would miss them. SQLite's backup includes them and only reads the
original.

On the machine that runs Navidrome, in the `navirewind` folder, create an empty file that only you can read:

```bash
install -m 600 /dev/null snapshot.db
```

Then fill it, using the real path of your `navidrome.db`. If Navidrome runs in Docker, the file is in the folder that
is mounted as `/data`:

```bash
sqlite3 -readonly /path/to/navidrome.db ".backup snapshot.db"
```

If the machine has no `sqlite3` command, Python 3 can do the same:

```bash
python3 -c 'import sqlite3, sys; sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True).backup(sqlite3.connect(sys.argv[2]))' /path/to/navidrome.db snapshot.db
```

The snapshot holds everyone's listening history and password data. Keep it private. To run navirewind on another
computer, copy the snapshot there with `scp -p`, which keeps the file private.

### 2. Fill in the settings

```bash
cp .env.example .env
```

Edit `.env`:

| Setting | Meaning |
|---|---|
| `COMPOSE_FILE` | Switches from the demo to your data. Leave it as it is |
| `SNAPSHOT` | Path to the snapshot |
| `ND_USER` | Your Navidrome username |
| `YEAR` | The year to show |
| `TZ_NAME` | Your time zone, such as `Europe/London` |
| `RUN_AS` | The user and group that own the snapshot, as numbers |
| `LISTEN` | Address and port to listen on. `127.0.0.1` is this computer only |

`RUN_AS` matters because the snapshot is readable only by its owner, so the container has to run as that user. This
command prints the right value:

```bash
stat -c %u:%g snapshot.db
```

If it prints `0:0`, the snapshot belongs to root. Give it to yourself with `sudo chown "$(id -u):$(id -g)" snapshot.db`
instead of running the container as root.

### 3. Start it

```bash
docker compose up -d --build
```

Open <http://localhost:4600>. If nothing loads, the reason is in the log:

```bash
docker compose logs --tail 5
```

`unable to open database file` means that `RUN_AS` does not match the owner of the snapshot.

To open it on your phone, set `LISTEN` to the computer's own LAN address, for example `192.168.1.10:4600`, and run
the start command again. Read [Privacy and security](#privacy-and-security) first.

It keeps running in the background, also after a restart of the computer. To stop it:

```bash
docker compose down
```

Your snapshot and settings stay.

### Refresh the data

The report is built once, when the program starts, and a running container keeps using the file it started with. So
make a new snapshot with the same two commands as in step 1, then recreate the container:

```bash
docker compose up -d --force-recreate
```

### Update to a new version

Your snapshot and settings stay the same. Get the new version:

```bash
git pull
```

Then build and start it:

```bash
docker compose up -d --build
```

If you use the [published image](#published-image), change its version in `compose.yaml` and run `docker compose up -d`
instead.

## Static export

An export is your year as 15 plain files. You can put them on any static web host, and visitors never touch your
server or database.

With Docker, after the setup above:

```bash
mkdir export
```

```bash
docker compose run --rm -v ./export:/export navirewind export --year 2026 --out /export
```

**Check the files before you publish them.** `report.json` holds your username and real listening habits.

The page has to come from a web server, because browsers block it when `index.html` is opened as a file. To look at it
on your own computer, run this and open <http://localhost:8000>:

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory export
```

Use a folder of its own. An export overwrites files with the same names and never deletes anything.

## Commands and settings

| Command | What it does |
|---|---|
| `navirewind demo` | Shows slides with made-up data |
| `navirewind demo --out <DIR>` | Writes the made-up slides as files |
| `navirewind serve --year <YEAR>` | Shows your slides in the browser |
| `navirewind export --year <YEAR> --out <DIR>` | Writes your slides as files |
| `navirewind report --year <YEAR>` | Prints your report as JSON |

The program itself reads these environment variables. With Docker, the Compose files and `.env`
set them for you, and `LISTEN` in `.env` changes the port.

| Variable | Used by | Meaning |
|---|---|---|
| `DB_PATH` | `serve`, `export`, `report` | Path to the snapshot. Required |
| `ND_USER` | `serve`, `export`, `report` | Navidrome username. Required |
| `TZ_NAME` | `serve`, `export`, `report` | Time zone name. Default: `Asia/Kolkata` |
| `PORT` | `serve`, `demo` | Port to listen on. Default: `4600` |

To run a command in the container, put it after `docker compose run --rm navirewind`:

```bash
docker compose run --rm navirewind report --year 2026
```

### Published image

Each release is also published as an image for 64-bit Intel and AMD computers. To use it instead of building, replace
`build: .` in `compose.yaml` with `image: ghcr.io/foursquare16/navirewind:1.1.0`. For other computers, such as a
Raspberry Pi, keep `build: .`.

## How it works

```
navidrome.db --backup--> snapshot.db --SQL--> plays --> report (JSON) --+--> web server
                                                                        |
                                                                        +--> static export
```

1. The program opens the snapshot read-only and loads one user's plays.
2. It turns them into a small report with only the numbers and names on the slides.
3. `serve` keeps that report in memory and closes the database. `export` writes it to a file.

It is written in Rust. The web page is plain HTML, CSS and JavaScript, without libraries, and is stored inside the
program. The motion uses the browser's Web Animations API, the tape is drawn on canvases and the sounds come from the
Web Audio API.
[docs/schema.md](docs/schema.md) describes the Navidrome tables it reads.

## How your stats are counted

- A play is one scrobble that Navidrome recorded. Exact duplicates (same song, same second) count once.
- Listening time adds up the full length of every played song. It is an estimate, since a scrobble does not prove
  that you heard the whole song.
- Years, days and hours follow your time zone.
- A song with several artists or genres counts once for each of them.
- The genre "Music" is left out, because it says nothing.
- Ties are sorted by name.
- If the recorded history does not cover the whole year, the slides show the date it starts.

## Limitations

- Your history starts on the day you installed Navidrome 0.59.0 or later. Earlier plays have no dates, so they are
  not shown.
- Deleting a song from Navidrome also deletes its plays, so they disappear from later snapshots.
- Each report covers one user and one year.
- The data is as old as the snapshot. Nothing updates live.
- The page needs an up-to-date browser. On an iPhone that means iOS 16 or later.
- The published image is for 64-bit Intel and AMD only. Building on other computers should work but is not tested.

If you want a full dashboard with live statistics, look at [Spindle](https://github.com/xmorose/spindle).

## Privacy and security

- **There is no login.** Anyone who can open the page can see your listening history. Keep real data on your home
  network, or put it behind something that asks for a login, such as Cloudflare Access. To share your year in public,
  publish a [static export](#static-export).
- Docker opens its ports past firewalls such as `ufw`, so `LISTEN` decides who can connect, not the firewall.
- Never mount Navidrome's live data folder into the container. It only needs the one snapshot file, read-only.
- The container runs as a normal user with a read-only filesystem, no Linux capabilities and no way to gain more
  rights. Its image holds only the program, with no shell.
- The page loads nothing from other websites.
- Git and the Docker build both ignore databases and `.env`.

## Development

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

## Licence

[MIT](LICENSE). The bundled font, Google Sans Flex, has its own licence: [OFL](web/fonts/OFL.txt).

navirewind is an independent project. It is not affiliated with Navidrome or Spotify.
