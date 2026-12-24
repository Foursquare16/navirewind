# Navidrome data findings

Checked on 2026-12-24 against a snapshot of Navidrome **0.65.0** (latest migration `20261127164354`).
Column names below come from the real schema, not from memory.

## Taking the snapshot

The live database is opened read-only and copied with SQLite's backup API, then the copy is moved to the development PC.
The server has no `sqlite3` command, so Python's built-in `sqlite3` module does the same job as `.backup`.

`snapshot.db` is ignored by git. It holds password data as well as listening history, so keep it private (mode 600).

## Tables used

| Table | Columns | Use |
|---|---|---|
| `scrobbles` | `id`, `media_file_id`, `user_id`, `submission_time` | One row per recorded play |
| `media_file` | `id`, `title`, `artist`, `album`, `album_id`, `album_artist`, `duration`, `missing` | Track details. `duration` is in seconds (real) |
| `user` | `id`, `user_name` | Find the user to report on |
| `media_file_artists` | `media_file_id`, `artist_id`, `role` | Every artist on a track. Use `role = 'artist'` |
| `artist` | `id`, `name` | Artist names |
| `media_file_tags`, `tag` | `media_file_id`, `tag_id`; `id`, `tag_name`, `tag_value` | Genres, where `tag_name = 'genre'` |
| `annotation` | `user_id`, `item_id`, `item_type`, `play_count`, `play_date` | All-time counts per user. Undated, so only used as a check |

## Timestamps

`scrobbles.submission_time` is an integer: Unix time in seconds, UTC. Convert it to `TZ_NAME` before grouping.

## History found

| | |
|---|---|
| First scrobble | 2026-09-10 (IST) |
| Latest scrobble | 2026-12-24 (IST) |
| Total rows | 1,746 |
| Rows in 2026 | 1,746 |

The server was set up on 2026-09-08. The scrobble rows match the all-time play counts for every track, so no Navidrome plays are missing.

**Mode: "2026 so far recorded", with the start date shown.** The history covers about three and a half months, not the full year.

## Things to handle

- `media_file.genre` is empty for every played track. Genres must come from `media_file_tags` and `tag`. A track can have none or several.
- A track can have several artists: 71 of 916 do.
- Deleting a track also deletes its scrobbles (`ON DELETE CASCADE`), so those plays vanish from later snapshots.
- A few scrobbles are exact duplicates: same track, user and second.
