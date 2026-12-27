//! Turns a list of plays into a yearly report. No SQL and no I/O in this file.

use std::collections::{BTreeMap, HashMap};

use jiff::Timestamp;
use jiff::civil::Date;
use jiff::tz::TimeZone;
use serde::Serialize;

/// One recorded play of one track.
pub struct Play {
    pub played_at: Timestamp,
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
    pub year: i16,
    pub username: String,
    /// Date of the user's first recorded play in any year.
    pub recording_started: Option<Date>,
    /// True when the recorded history does not reach both ends of the year.
    pub partial_year: bool,
    pub total_plays: u32,
    /// Sum of track lengths. A scrobble does not prove the whole track was heard.
    pub estimated_minutes: u64,
    pub top_songs: Vec<Ranked>,
    pub top_artists: Vec<Ranked>,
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
    pub date: Date,
    pub plays: u32,
}

#[derive(Clone, Copy, Serialize)]
pub struct Streak {
    pub days: u32,
    pub start: Date,
    pub end: Date,
}

const TOP_COUNT: usize = 5;

/// A generic tag that says nothing about the music, so it is not reported as a genre.
const CATCH_ALL_GENRE: &str = "Music";

/// Builds the report for one calendar year in `time_zone`.
/// `plays` is the user's whole history, in any order.
pub fn build_report(plays: &[Play], username: &str, year: i16, time_zone: &TimeZone) -> Report {
    let local_date = |play: &Play| time_zone.to_datetime(play.played_at).date();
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
        let local_time = time_zone.to_datetime(play.played_at);
        if local_time.year() != year {
            continue;
        }

        total_plays += 1;
        seconds += play.duration_seconds;
        plays_by_hour[local_time.hour() as usize] += 1;
        *plays_by_day.entry(local_time.date()).or_insert(0) += 1;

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
        top_artists: top(artists),
        top_albums: top(albums),
        top_genres: top(genres),
        busiest_day: busiest_day(&plays_by_day),
        longest_streak: longest_streak(&plays_by_day),
        plays_by_hour,
    }
}

/// The last play stands in for the snapshot date, which the database does not record.
fn covers_year(first: Option<Date>, last: Option<Date>, year: i16) -> bool {
    let (Some(first), Some(last)) = (first, last) else {
        return false;
    };
    (first.year(), first.day_of_year()) <= (year, 1)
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
fn busiest_day(plays_by_day: &BTreeMap<Date, u32>) -> Option<BusiestDay> {
    let mut busiest: Option<BusiestDay> = None;
    for (&date, &plays) in plays_by_day {
        if busiest.is_none_or(|best| plays > best.plays) {
            busiest = Some(BusiestDay { date, plays });
        }
    }
    busiest
}

/// The longest run of days in a row with a play, or the earliest one if several tie.
fn longest_streak(plays_by_day: &BTreeMap<Date, u32>) -> Option<Streak> {
    let mut longest: Option<Streak> = None;
    let mut current: Option<Streak> = None;
    for &date in plays_by_day.keys() {
        let streak = match current {
            Some(run) if run.end.tomorrow().ok() == Some(date) => Streak {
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
    use jiff::SignedDuration;

    const KOLKATA: &str = "Asia/Kolkata";
    const NEW_YORK: &str = "America/New_York";

    /// The real function, but with the time zone given by its name.
    fn build_report(plays: &[Play], username: &str, year: i16, zone: &str) -> Report {
        super::build_report(plays, username, year, &TimeZone::get(zone).unwrap())
    }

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

        let report = build_report(&plays, "sam", 2026, KOLKATA);

        assert_eq!(report.total_plays, 1);
        assert_eq!(report.plays_by_hour[0], 1);
        assert_eq!(report.busiest_day.unwrap().date.to_string(), "2026-01-01");
        assert_eq!(build_report(&plays, "sam", 2025, KOLKATA).total_plays, 0);
    }

    #[test]
    fn songs_are_ranked_by_plays_then_name() {
        let plays = [
            play("2026-05-01T10:00:00Z", "c", "1"),
            play("2026-05-01T11:00:00Z", "b", "1"),
            play("2026-05-01T12:00:00Z", "a", "1"),
            play("2026-05-01T13:00:00Z", "c", "1"),
        ];

        let report = build_report(&plays, "sam", 2026, KOLKATA);

        assert_eq!(
            names_and_plays(&report.top_songs),
            [("Song c", 2), ("Song a", 1), ("Song b", 1)]
        );
        assert_eq!(report.estimated_minutes, 12);
    }

    #[test]
    fn the_five_top_artists_are_ranked_by_plays_then_name() {
        // Six artists: e and b tie for second place, and f does not make the list.
        let counts = [("a", 2), ("b", 4), ("c", 3), ("d", 5), ("e", 4), ("f", 1)];
        let mut plays = Vec::new();
        for (id, count) in counts {
            for _ in 0..count {
                let mut play = play("2026-05-01T10:00:00Z", id, "1");
                play.artists = vec![artist(id)];
                plays.push(play);
            }
        }

        let report = build_report(&plays, "sam", 2026, KOLKATA);

        assert_eq!(
            names_and_plays(&report.top_artists),
            [
                ("Band d", 5),
                ("Band b", 4),
                ("Band e", 4),
                ("Band c", 3),
                ("Band a", 2)
            ]
        );
    }

    #[test]
    fn every_artist_and_genre_on_a_track_gets_a_full_play() {
        let plays = [play("2026-05-01T10:00:00Z", "x", "1")];

        let report = build_report(&plays, "sam", 2026, KOLKATA);

        assert_eq!(
            names_and_plays(&report.top_artists),
            [("Band a", 1), ("Band b", 1)]
        );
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

        let report = build_report(&[mixed, only_catch_all], "sam", 2026, KOLKATA);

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

        let report = build_report(&plays, "sam", 2026, KOLKATA);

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

        let streak = build_report(&plays, "sam", 2026, KOLKATA)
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

        let report = build_report(&plays, "sam", 2026, KOLKATA);

        assert_eq!(report.recording_started.unwrap().to_string(), "2026-09-10");
        assert!(report.partial_year);
        assert!(!build_report(&plays, "sam", 2027, KOLKATA).partial_year);
        assert!(build_report(&plays, "sam", 2028, KOLKATA).partial_year);
    }

    #[test]
    fn the_year_starts_and_ends_at_local_midnight() {
        // The first and last second of 2026 in each zone, written in UTC.
        let cases = [
            (KOLKATA, "2025-12-31T18:30:00Z", "2026-12-31T18:29:59Z"),
            (NEW_YORK, "2026-01-01T05:00:00Z", "2027-01-01T04:59:59Z"),
        ];
        for (zone, first, last) in cases {
            let mut plays = [play(first, "x", "1"), play(last, "x", "1")];
            let report = build_report(&plays, "sam", 2026, zone);
            assert_eq!(report.total_plays, 2, "{zone}");
            assert!(!report.partial_year, "{zone}");

            // One second further out, both plays belong to the years next door.
            plays[0].played_at -= SignedDuration::from_secs(1);
            plays[1].played_at += SignedDuration::from_secs(1);
            let total = |year| build_report(&plays, "sam", year, zone).total_plays;
            assert_eq!([total(2025), total(2026), total(2027)], [1, 0, 1], "{zone}");
        }
    }

    #[test]
    fn a_new_day_starts_at_local_midnight() {
        // The last second of 1 May and the first second of 2 May in each zone.
        let cases = [
            (KOLKATA, "2026-05-01T18:29:59Z", "2026-05-01T18:30:00Z"),
            (NEW_YORK, "2026-05-02T03:59:59Z", "2026-05-02T04:00:00Z"),
        ];
        for (zone, before, after) in cases {
            let plays = [play(before, "x", "1"), play(after, "x", "1")];

            let report = build_report(&plays, "sam", 2026, zone);

            assert_eq!(report.plays_by_hour[23], 1, "{zone}");
            assert_eq!(report.plays_by_hour[0], 1, "{zone}");
            let streak = report.longest_streak.unwrap();
            assert_eq!(streak.start.to_string(), "2026-05-01", "{zone}");
            assert_eq!(streak.end.to_string(), "2026-05-02", "{zone}");
        }
    }

    #[test]
    fn daylight_saving_changes_move_the_local_hour() {
        let hours = |times: [&str; 2]| {
            let plays = times.map(|time| play(time, "x", "1"));
            build_report(&plays, "sam", 2026, NEW_YORK).plays_by_hour
        };

        // Clocks jump from 01:59:59 to 03:00:00 on 8 March, so hour 2 does not exist.
        let spring = hours(["2026-03-08T06:59:59Z", "2026-03-08T07:00:00Z"]);
        assert_eq!(spring[1..4], [1, 0, 1]);

        // Clocks go back from 01:59:59 to 01:00:00 on 1 November, so hour 1 happens twice.
        let autumn = hours(["2026-11-01T05:30:00Z", "2026-11-01T06:30:00Z"]);
        assert_eq!(autumn[1], 2);
    }

    #[test]
    fn ties_do_not_depend_on_the_order_of_plays() {
        // Everything ties: six tracks with one play each, in three runs of two days.
        // Names run against the dates, so arrival order cannot give the right answer by luck.
        let mut plays = [
            ("f", "2026-05-01T10:00:00Z"),
            ("e", "2026-05-02T10:00:00Z"),
            ("d", "2026-05-04T10:00:00Z"),
            ("c", "2026-05-05T10:00:00Z"),
            ("b", "2026-05-07T10:00:00Z"),
            ("a", "2026-05-08T10:00:00Z"),
        ]
        .map(|(id, time)| {
            let mut play = play(time, id, id);
            play.artists = vec![artist(id)];
            play.genres = vec![format!("Genre {id}")];
            play
        });

        for _ in 0..plays.len() {
            plays.rotate_left(1);
            let report = build_report(&plays, "sam", 2026, KOLKATA);

            assert_eq!(
                names_and_plays(&report.top_songs),
                ["Song a", "Song b", "Song c", "Song d", "Song e"].map(|name| (name, 1))
            );
            assert_eq!(
                names_and_plays(&report.top_genres),
                ["Genre a", "Genre b", "Genre c", "Genre d", "Genre e"].map(|name| (name, 1))
            );
            // The albums share a name, so their artists decide the order.
            let album_artists = report.top_albums.into_iter().map(|a| a.artist.unwrap());
            assert!(
                album_artists.eq(["a", "b", "c", "d", "e"].map(|id| format!("Artist of {id}")))
            );
            assert_eq!(
                names_and_plays(&report.top_artists),
                ["Band a", "Band b", "Band c", "Band d", "Band e"].map(|name| (name, 1))
            );
            assert_eq!(report.busiest_day.unwrap().date.to_string(), "2026-05-01");
            let streak = report.longest_streak.unwrap();
            assert_eq!(streak.start.to_string(), "2026-05-01");
            assert_eq!(streak.end.to_string(), "2026-05-02");
        }
    }

    /// The longest streak as (days, start, end), with one play at noon UTC on each date.
    fn streak_of(dates: &[&str], year: i16) -> (u32, String, String) {
        let plays: Vec<Play> = dates
            .iter()
            .map(|date| play(&format!("{date}T12:00:00Z"), "x", "1"))
            .collect();
        let streak = build_report(&plays, "sam", year, KOLKATA)
            .longest_streak
            .unwrap();
        (
            streak.days,
            streak.start.to_string(),
            streak.end.to_string(),
        )
    }

    fn streak(days: u32, start: &str, end: &str) -> (u32, String, String) {
        (days, start.to_string(), end.to_string())
    }

    #[test]
    fn a_single_day_is_a_streak_of_one_however_many_plays_it_has() {
        let one_day = streak(1, "2026-05-01", "2026-05-01");

        assert_eq!(streak_of(&["2026-05-01"], 2026), one_day);
        assert_eq!(streak_of(&["2026-05-01"; 3], 2026), one_day);
    }

    #[test]
    fn a_streak_continues_across_a_month_end() {
        assert_eq!(
            streak_of(&["2026-02-27", "2026-02-28", "2026-03-01"], 2026),
            streak(3, "2026-02-27", "2026-03-01")
        );
    }

    #[test]
    fn a_streak_is_cut_at_new_year() {
        let dates = [
            "2025-12-30",
            "2025-12-31",
            "2026-01-01",
            "2026-01-02",
            "2026-01-03",
        ];

        assert_eq!(
            streak_of(&dates, 2025),
            streak(2, "2025-12-30", "2025-12-31")
        );
        assert_eq!(
            streak_of(&dates, 2026),
            streak(3, "2026-01-01", "2026-01-03")
        );
    }

    fn assert_no_stats(report: &Report) {
        assert_eq!(report.total_plays, 0);
        assert_eq!(report.estimated_minutes, 0);
        assert!(report.top_songs.is_empty());
        assert!(report.top_artists.is_empty());
        assert!(report.top_albums.is_empty());
        assert!(report.top_genres.is_empty());
        assert!(report.busiest_day.is_none());
        assert!(report.longest_streak.is_none());
        assert_eq!(report.plays_by_hour, [0; 24]);
    }

    #[test]
    fn no_plays_give_an_empty_report() {
        let report = build_report(&[], "sam", 2026, KOLKATA);

        assert_no_stats(&report);
        assert!(report.recording_started.is_none());
        assert!(report.partial_year);
    }

    #[test]
    fn plays_in_other_years_are_left_out() {
        let plays = [
            play("2025-05-01T10:00:00Z", "x", "1"),
            play("2027-05-01T10:00:00Z", "x", "1"),
        ];

        let report = build_report(&plays, "sam", 2026, KOLKATA);

        assert_no_stats(&report);
        assert_eq!(report.recording_started.unwrap().to_string(), "2025-05-01");
    }

    #[test]
    fn a_track_without_artists_genres_or_album_name_still_counts() {
        let mut bare = play("2026-05-01T10:00:00Z", "x", "1");
        bare.artists.clear();
        bare.genres.clear();
        bare.album.clear();

        let report = build_report(&[bare], "sam", 2026, KOLKATA);

        assert_eq!(report.total_plays, 1);
        assert_eq!(report.estimated_minutes, 3);
        assert_eq!(names_and_plays(&report.top_songs), [("Song x", 1)]);
        assert!(report.top_artists.is_empty());
        assert!(report.top_genres.is_empty());
        assert!(report.top_albums.is_empty());
    }
}
