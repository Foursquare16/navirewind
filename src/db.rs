//! All SQL lives here. No other file knows the Navidrome schema.

use std::collections::HashMap;
use std::error::Error;
use std::fs;

use chrono::DateTime;
use rusqlite::{Connection, OpenFlags, OptionalExtension};

use crate::stats::{Artist, Play};

pub struct User {
    pub id: String,
    pub name: String,
}

/// Opens a snapshot without writing anything to the file or its folder.
pub fn open_snapshot(path: &str) -> Result<Connection, Box<dyn Error>> {
    // The full path without symlinks, because SQLite keeps the WAL file next to the real database.
    let path = fs::canonicalize(path)
        .map_err(|e| format!("cannot open database {path}: {e}"))?
        .display()
        .to_string();
    if !fs::metadata(&path)?.is_file() {
        return Err(format!("cannot open database {path}: not a file").into());
    }
    // `immutable` below makes SQLite skip the WAL file, so recent plays would be missed.
    if fs::metadata(format!("{path}-wal")).is_ok_and(|wal| wal.len() > 0) {
        return Err(format!(
            "{path} has unsaved changes in {path}-wal, so it may be a live database; \
             make a snapshot with SQLite's .backup command and use that"
        )
        .into());
    }

    // These characters have a special meaning in a file: URI.
    let escaped = path
        .replace('%', "%25")
        .replace('?', "%3f")
        .replace('#', "%23");
    // The snapshot is still marked as WAL, and SQLite normally creates helper files to read one.
    // `immutable` promises that the file will not change, so a read-only folder works.
    let uri = format!("file:{escaped}?mode=ro&immutable=1");
    let flags = OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI;
    Ok(Connection::open_with_flags(uri, flags)?)
}

/// Finds a user by name, ignoring ASCII case. An exact match wins.
pub fn find_user(db: &Connection, name: &str) -> rusqlite::Result<Option<User>> {
    db.query_row(
        "SELECT id, user_name FROM user
         WHERE user_name = ?1 COLLATE NOCASE
         ORDER BY user_name = ?1 DESC, user_name
         LIMIT 1",
        [name],
        |row| {
            Ok(User {
                id: row.get(0)?,
                name: row.get(1)?,
            })
        },
    )
    .optional()
}

/// Loads the user's whole history. DISTINCT counts exact duplicate scrobbles once.
pub fn load_plays(db: &Connection, user_id: &str) -> rusqlite::Result<Vec<Play>> {
    let artists = load_artists(db)?;
    let genres = load_genres(db)?;

    let mut query = db.prepare(
        "SELECT DISTINCT s.submission_time, m.id, m.title,
                iif(m.artist = '[Unknown Artist]', '', m.artist), m.album_id,
                iif(m.album = '[Unknown Album]', '', m.album),
                iif(m.album_artist = '[Unknown Artist]', '', m.album_artist), m.duration
         FROM scrobbles s
         JOIN media_file m ON m.id = s.media_file_id
         WHERE s.user_id = ?1",
    )?;
    let plays = query.query_map([user_id], |row| {
        let seconds: i64 = row.get(0)?;
        let track_id: String = row.get(1)?;
        Ok(Play {
            played_at: DateTime::from_timestamp(seconds, 0)
                .ok_or(rusqlite::Error::IntegralValueOutOfRange(0, seconds))?,
            title: row.get(2)?,
            track_artist: row.get(3)?,
            album_id: row.get(4)?,
            album: row.get(5)?,
            album_artist: row.get(6)?,
            duration_seconds: row.get(7)?,
            artists: artists.get(&track_id).cloned().unwrap_or_default(),
            genres: genres.get(&track_id).cloned().unwrap_or_default(),
            track_id,
        })
    })?;
    plays.collect()
}

/// Artists of each track, keyed by track ID.
fn load_artists(db: &Connection) -> rusqlite::Result<HashMap<String, Vec<Artist>>> {
    // DISTINCT because one artist can be listed twice with different sub-roles.
    let mut query = db.prepare(
        "SELECT DISTINCT mfa.media_file_id, a.id, a.name
         FROM media_file_artists mfa
         JOIN artist a ON a.id = mfa.artist_id
         WHERE mfa.role = 'artist' AND a.name <> '[Unknown Artist]'",
    )?;
    let mut rows = query.query([])?;
    let mut artists: HashMap<String, Vec<Artist>> = HashMap::new();
    while let Some(row) = rows.next()? {
        let artist = Artist {
            id: row.get(1)?,
            name: row.get(2)?,
        };
        artists.entry(row.get(0)?).or_default().push(artist);
    }
    Ok(artists)
}

/// Genres of each track, keyed by track ID.
fn load_genres(db: &Connection) -> rusqlite::Result<HashMap<String, Vec<String>>> {
    let mut query = db.prepare(
        "SELECT mft.media_file_id, t.tag_value
         FROM media_file_tags mft
         JOIN tag t ON t.id = mft.tag_id
         WHERE t.tag_name = 'genre'",
    )?;
    let mut rows = query.query([])?;
    let mut genres: HashMap<String, Vec<String>> = HashMap::new();
    while let Some(row) = rows.next()? {
        genres.entry(row.get(0)?).or_default().push(row.get(1)?);
    }
    Ok(genres)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::{PermissionsExt, symlink};

    /// The parts of the Navidrome schema that this file reads.
    const TABLES: &str = "
        CREATE TABLE user (id, user_name);
        CREATE TABLE scrobbles (media_file_id, user_id, submission_time);
        CREATE TABLE media_file
            (id, title, artist, album_id, album, album_artist, duration REAL);
        CREATE TABLE artist (id, name);
        CREATE TABLE media_file_artists (media_file_id, artist_id, role, sub_role);
        CREATE TABLE tag (id, tag_name, tag_value);
        CREATE TABLE media_file_tags (media_file_id, tag_id);";

    #[test]
    fn reads_a_wal_snapshot_from_a_read_only_folder() {
        let folder = std::env::temp_dir().join(format!("navirewind test {}", std::process::id()));
        fs::create_dir(&folder).unwrap();
        let file = folder.join("snapshot.db");
        let path = file.to_str().unwrap();
        // Dropping this connection at the end of the statement folds the WAL into the file.
        Connection::open(path)
            .unwrap()
            .execute_batch(&format!(
                "PRAGMA journal_mode = WAL;
                 {TABLES}
                 INSERT INTO user VALUES ('u1', 'Sam'), ('u2', 'Alex'), ('u3', 'sam');
                 INSERT INTO media_file VALUES ('t1', 'Song', 'A & B', 'al', 'Album', 'A', 60);
                 INSERT INTO artist VALUES ('a', 'A'), ('b', 'B'), ('c', 'C');
                 INSERT INTO media_file_artists VALUES
                     ('t1', 'a', 'artist', ''), ('t1', 'a', 'artist', 'x'),
                     ('t1', 'b', 'artist', ''), ('t1', 'c', 'composer', '');
                 INSERT INTO tag VALUES ('g', 'genre', 'Rock'), ('m', 'mood', 'Calm');
                 INSERT INTO media_file_tags VALUES ('t1', 'g'), ('t1', 'm');
                 INSERT INTO scrobbles VALUES
                     ('t1', 'u1', 100), ('t1', 'u1', 100), ('t1', 'u1', 200), ('t1', 'u2', 300);",
            ))
            .unwrap();
        fs::set_permissions(&file, fs::Permissions::from_mode(0o444)).unwrap();
        fs::set_permissions(&folder, fs::Permissions::from_mode(0o555)).unwrap();

        let db = open_snapshot(path).unwrap();
        let user = find_user(&db, "sAM").unwrap().unwrap();
        let plays = load_plays(&db, &user.id).unwrap();

        assert_eq!(user.name, "Sam");
        assert_eq!(plays.len(), 2);
        assert_eq!(plays[0].artists.len(), 2);
        assert_eq!(plays[0].genres, ["Rock"]);
        assert_eq!(find_user(&db, "sam").unwrap().unwrap().id, "u3");
        assert!(find_user(&db, "nobody").unwrap().is_none());

        fs::set_permissions(&folder, fs::Permissions::from_mode(0o755)).unwrap();
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn a_live_database_is_refused_even_through_a_symlink() {
        let folder = std::env::temp_dir().join(format!("navirewind live {}", std::process::id()));
        fs::create_dir(&folder).unwrap();
        let file = folder.join("navidrome.db");
        let link = folder.join("link.db");
        symlink(&file, &link).unwrap();
        // While this connection stays open, its changes stay in the WAL file.
        let live = Connection::open(&file).unwrap();
        live.execute_batch(&format!("PRAGMA journal_mode = WAL; {TABLES}"))
            .unwrap();

        for path in [&file, &link] {
            let error = open_snapshot(path.to_str().unwrap()).unwrap_err();
            assert!(error.to_string().contains("live database"), "{error}");
        }

        drop(live);
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn missing_track_details_are_loaded_as_empty() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(&format!(
            "{TABLES}
             INSERT INTO media_file VALUES
                 ('t1', 'Song', '[Unknown Artist]', 'al', '[Unknown Album]', '[Unknown Artist]', 60);
             INSERT INTO artist VALUES ('?', '[Unknown Artist]');
             INSERT INTO media_file_artists VALUES ('t1', '?', 'artist', '');
             INSERT INTO scrobbles VALUES ('t1', 'u1', 100);"
        ))
        .unwrap();

        let plays = load_plays(&db, "u1").unwrap();

        assert_eq!(plays.len(), 1);
        assert_eq!(plays[0].album, "");
        assert!(plays[0].artists.is_empty());
        assert!(plays[0].genres.is_empty());
        assert_eq!(plays[0].track_artist, "");
        assert_eq!(plays[0].album_artist, "");
        assert!(load_plays(&db, "u2").unwrap().is_empty());
    }
}
