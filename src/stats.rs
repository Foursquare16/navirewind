//! Turns a list of plays into a yearly report. No SQL and no I/O in this file.

use std::collections::{BTreeMap, HashMap};

use chrono::{DateTime, Datelike, NaiveDate, Timelike, Utc};
use chrono_tz::Tz;
use serde::Serialize;

/// One recorded play of one track.
pub struct Play {
    pub played_at: DateTime<Utc>,
    pub track_id: String,
    pub title: String,
    pub track_artist: String,
    pub album_id: String,
    pub album: String,
    pub album_artist: String,
    pub duration_seconds: f64,
    pub artists: Vec<Artist>,
    pub genres: Vec<String>,
}

#[derive(Clone)]
pub struct Artist {
    pub id: String,
    pub name: String,
}

#[derive(Serialize)]
pub struct Report {
    pub year: i32,
    pub username: String,
    /// Date of the user's first recorded play in any year.
    pub recording_started: Option<NaiveDate>,
    /// True when the recorded history does not reach both ends of the year.
    pub partial_year: bool,
    pub total_plays: u32,
    /// Sum of track lengths. A scrobble does not prove the whole track was heard.
    pub estimated_minutes: u64,
    pub top_songs: Vec<Ranked>,
    pub top_artist: Option<Ranked>,
    pub top_albums: Vec<Ranked>,
    pub top_genres: Vec<Ranked>,
    pub busiest_day: Option<BusiestDay>,
    pub longest_streak: Option<Streak>,
    /// Index 0 is midnight to 00:59, index 23 is 23:00 to 23:59.
    pub plays_by_hour: [u32; 24],
}

/// A song, artist, album or genre with its play count.
#[derive(Serialize)]
pub struct Ranked {
    pub name: String,
    /// Only songs and albums have one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub artist: Option<String>,
    pub plays: u32,
}

#[derive(Clone, Copy, Serialize)]
pub struct BusiestDay {
    pub date: NaiveDate,
    pub plays: u32,
}

#[derive(Clone, Copy, Serialize)]
pub struct Streak {
    pub days: u32,
    pub start: NaiveDate,
    pub end: NaiveDate,
}

const TOP_COUNT: usize = 5;

/// A generic tag that says nothing about the music, so it is not reported as a genre.
const CATCH_ALL_GENRE: &str = "Music";

/// Builds the report for one calendar year in `time_zone`.
/// `plays` is the user's whole history, in any order.
pub fn build_report(plays: &[Play], username: &str, year: i32, time_zone: Tz) -> Report {
    let local_date = |play: &Play| play.played_at.with_timezone(&time_zone).date_naive();
    let first_date = plays.iter().map(local_date).min();
    let last_date = plays.iter().map(local_date).max();

    let mut total_plays = 0;
    let mut seconds = 0.0;
    let mut plays_by_hour = [0; 24];
    // A BTreeMap keeps its keys sorted, so the days come out in date order.
    let mut plays_by_day = BTreeMap::new();
    // Keyed by ID, so different items that share a name are not merged.
    let mut songs = HashMap::new();
    let mut albums = HashMap::new();
    let mut artists = HashMap::new();
    let mut genres = HashMap::new();

    for play in plays {
        let local_time = play.played_at.with_timezone(&time_zone);
        if local_time.year() != year {
            continue;
        }

        total_plays += 1;
        seconds += play.duration_seconds;
        plays_by_hour[local_time.hour() as usize] += 1;
        *plays_by_day.entry(local_time.date_naive()).or_insert(0) += 1;

        add_play(
            &mut songs,
            &play.track_id,
            &play.title,
            Some(&play.track_artist),
        );
        add_play(
            &mut albums,
            &play.album_id,
            &play.album,
            Some(&play.album_artist),
        );
        for artist in &play.artists {
            add_play(&mut artists, &artist.id, &artist.name, None);
        }
        for genre in &play.genres {
            if !genre.eq_ignore_ascii_case(CATCH_ALL_GENRE) {
                add_play(&mut genres, genre, genre, None);
            }
        }
    }

    Report {
        year,
        username: username.to_string(),
        recording_started: first_date,
        partial_year: !covers_year(first_date, last_date, year),
        total_plays,
        estimated_minutes: (seconds / 60.0).round() as u64,
        top_songs: top(songs),
        top_artist: top(artists).into_iter().next(),
        top_albums: top(albums),
        top_genres: top(genres),
        busiest_day: busiest_day(&plays_by_day),
        longest_streak: longest_streak(&plays_by_day),
        plays_by_hour,
    }
}

/// The last play stands in for the snapshot date, which the database does not record.
fn covers_year(first: Option<NaiveDate>, last: Option<NaiveDate>, year: i32) -> bool {
    let (Some(first), Some(last)) = (first, last) else {
        return false;
    };
    (first.year(), first.ordinal()) <= (year, 1)
        && (last.year(), last.month(), last.day()) >= (year, 12, 31)
}

/// Adds one play to the item with this ID. Items without a name are left out.
fn add_play(counts: &mut HashMap<String, Ranked>, id: &str, name: &str, artist: Option<&str>) {
    if name.is_empty() {
        return;
    }
    let item = counts.entry(id.to_string()).or_insert_with(|| Ranked {
        name: name.to_string(),
        artist: artist.map(str::to_string),
        plays: 0,
    });
    item.plays += 1;
}

/// The most played items. Ties are broken by name, then artist.
fn top(counts: HashMap<String, Ranked>) -> Vec<Ranked> {
    let mut items: Vec<Ranked> = counts.into_values().collect();
    items.sort_by(|a, b| {
        b.plays
            .cmp(&a.plays)
            .then_with(|| a.name.cmp(&b.name))
            .then_with(|| a.artist.cmp(&b.artist))
    });
    items.truncate(TOP_COUNT);
    items
}

/// The day with the most plays, or the earliest one if several tie.
fn busiest_day(plays_by_day: &BTreeMap<NaiveDate, u32>) -> Option<BusiestDay> {
    let mut busiest: Option<BusiestDay> = None;
    for (&date, &plays) in plays_by_day {
        if busiest.is_none_or(|best| plays > best.plays) {
            busiest = Some(BusiestDay { date, plays });
        }
    }
    busiest
}

/// The longest run of days in a row with a play, or the earliest one if several tie.
fn longest_streak(plays_by_day: &BTreeMap<NaiveDate, u32>) -> Option<Streak> {
    let mut longest: Option<Streak> = None;
    let mut current: Option<Streak> = None;
    for &date in plays_by_day.keys() {
        let streak = match current {
            Some(run) if run.end.succ_opt() == Some(date) => Streak {
                days: run.days + 1,
                start: run.start,
                end: date,
            },
            _ => Streak {
                days: 1,
                start: date,
                end: date,
            },
        };
        if longest.is_none_or(|best| streak.days > best.days) {
            longest = Some(streak);
        }
        current = Some(streak);
    }
    longest
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono_tz::Asia::Kolkata;

    /// A three-minute play of a made-up track. `time` is in UTC.
    fn play(time: &str, track: &str, album_id: &str) -> Play {
        Play {
            played_at: time.parse().unwrap(),
            track_id: track.to_string(),
            title: format!("Song {track}"),
            track_artist: "Band A & Band B".to_string(),
            album_id: album_id.to_string(),
            album: "Same Name".to_string(),
            album_artist: format!("Artist of {album_id}"),
            duration_seconds: 180.0,
            artists: vec![artist("a"), artist("b")],
            genres: vec!["Rock".to_string(), "Pop".to_string()],
        }
    }

    fn artist(id: &str) -> Artist {
        Artist {
            id: id.to_string(),
            name: format!("Band {id}"),
        }
    }

    fn names_and_plays(items: &[Ranked]) -> Vec<(&str, u32)> {
        items.iter().map(|i| (i.name.as_str(), i.plays)).collect()
    }

    #[test]
    fn year_day_and_hour_use_the_configured_time_zone() {
        // 19:00 UTC on 31 December is 00:30 on 1 January in Kolkata.
        let plays = [play("2025-12-31T19:00:00Z", "x", "1")];

        let report = build_report(&plays, "sam", 2026, Kolkata);

        assert_eq!(report.total_plays, 1);
        assert_eq!(report.plays_by_hour[0], 1);
        assert_eq!(report.busiest_day.unwrap().date.to_string(), "2026-01-01");
        assert_eq!(build_report(&plays, "sam", 2025, Kolkata).total_plays, 0);
    }

    #[test]
    fn songs_are_ranked_by_plays_then_name() {
        let plays = [
            play("2026-05-01T10:00:00Z", "c", "1"),
            play("2026-05-01T11:00:00Z", "b", "1"),
            play("2026-05-01T12:00:00Z", "a", "1"),
            play("2026-05-01T13:00:00Z", "c", "1"),
        ];

        let report = build_report(&plays, "sam", 2026, Kolkata);

        assert_eq!(
            names_and_plays(&report.top_songs),
            [("Song c", 2), ("Song a", 1), ("Song b", 1)]
        );
        assert_eq!(report.estimated_minutes, 12);
    }

    #[test]
    fn every_artist_and_genre_on_a_track_gets_a_full_play() {
        let plays = [play("2026-05-01T10:00:00Z", "x", "1")];

        let report = build_report(&plays, "sam", 2026, Kolkata);

        assert_eq!(report.top_artist.unwrap().name, "Band a");
        assert_eq!(
            names_and_plays(&report.top_genres),
            [("Pop", 1), ("Rock", 1)]
        );
    }

    #[test]
    fn the_catch_all_genre_is_ignored() {
        let mut mixed = play("2026-05-01T10:00:00Z", "x", "1");
        mixed.genres = ["Music", "MUSIC", "Dance Music", "Musical"]
            .map(String::from)
            .to_vec();
        let mut only_catch_all = play("2026-05-01T11:00:00Z", "y", "1");
        only_catch_all.genres = vec!["music".to_string()];

        let report = build_report(&[mixed, only_catch_all], "sam", 2026, Kolkata);

        assert_eq!(
            names_and_plays(&report.top_genres),
            [("Dance Music", 1), ("Musical", 1)]
        );
        assert_eq!(report.total_plays, 2);
    }

    #[test]
    fn albums_with_the_same_name_stay_separate() {
        let plays = [
            play("2026-05-01T10:00:00Z", "x", "1"),
            play("2026-05-01T11:00:00Z", "y", "2"),
        ];

        let report = build_report(&plays, "sam", 2026, Kolkata);

        assert_eq!(
            names_and_plays(&report.top_albums),
            [("Same Name", 1), ("Same Name", 1)]
        );
    }

    #[test]
    fn longest_streak_stops_at_a_missed_day() {
        let plays = [
            play("2026-05-01T10:00:00Z", "x", "1"),
            play("2026-05-03T10:00:00Z", "x", "1"),
            play("2026-05-04T10:00:00Z", "x", "1"),
        ];

        let streak = build_report(&plays, "sam", 2026, Kolkata)
            .longest_streak
            .unwrap();

        assert_eq!(streak.days, 2);
        assert_eq!(streak.start.to_string(), "2026-05-03");
        assert_eq!(streak.end.to_string(), "2026-05-04");
    }

    #[test]
    fn a_year_is_partial_unless_history_reaches_both_ends() {
        let plays = [
            play("2026-09-10T10:00:00Z", "x", "1"),
            play("2028-01-02T10:00:00Z", "x", "1"),
        ];

        let report = build_report(&plays, "sam", 2026, Kolkata);

        assert_eq!(report.recording_started.unwrap().to_string(), "2026-09-10");
        assert!(report.partial_year);
        assert!(!build_report(&plays, "sam", 2027, Kolkata).partial_year);
        assert!(build_report(&plays, "sam", 2028, Kolkata).partial_year);
    }
}
