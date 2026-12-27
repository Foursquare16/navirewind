//! A year of made-up plays, so the slides can be shown without a database.

use chrono::NaiveDate;
use chrono_tz::Tz;

use crate::stats::{Artist, Play, Report, build_report};

const YEAR: i32 = 2026;

/// Title, artists, album, genre and length in seconds. Every name is invented.
/// Tracks nearer the top are played more often.
type Track = (
    &'static str,
    &'static [&'static str],
    &'static str,
    &'static str,
    u32,
);

#[rustfmt::skip] // One track per line is easier to read.
const TRACKS: [Track; 24] = [
    ("Rooftop Marmalade", &["The Copper Otters"], "Low Tide Arithmetic", "Indie Pop", 214),
    ("Moss on the Modem", &["Saffron Dialtone", "Juno Pellworth"], "Night Bus Botany", "Synthwave", 247),
    ("Lanterns for Tuesday", &["Juno Pellworth"], "Postcards to the Attic", "Folk", 198),
    ("Biscuit Tin Heart", &["The Copper Otters"], "Low Tide Arithmetic", "Indie Pop", 186),
    ("Overdue Library Waltz", &["Odd Sock Orchestra"], "Laundry Day Overture", "Jazz", 305),
    ("Window Seat Astronomy", &["Marigold Static"], "Umbrella Weather Report", "Dream Pop", 262),
    ("Neon Puddle Parade", &["Saffron Dialtone"], "Night Bus Botany", "Synthwave", 229),
    ("The Lighthouse Forgot", &["The Copper Otters", "Marigold Static"], "Low Tide Arithmetic", "Indie Pop", 241),
    ("Kettle Song in Blue", &["Juno Pellworth"], "Postcards to the Attic", "Jazz", 173),
    ("Goodnight Vending Machine", &["Tin Harbour Choir"], "Borrowed Escalators", "Ambient", 356),
    ("Fern Street After Rain", &["Marigold Static"], "Umbrella Weather Report", "Dream Pop", 278),
    ("Mismatched Mittens", &["Odd Sock Orchestra"], "Laundry Day Overture", "Jazz", 264),
    ("Teaspoon Galaxy", &["The Copper Otters"], "Low Tide Arithmetic", "Dream Pop", 203),
    ("Last Tram to Nowhere Much", &["Saffron Dialtone"], "Night Bus Botany", "Ambient", 252),
    ("Pocketful of Thunderstorms", &["Juno Pellworth"], "Postcards to the Attic", "Folk", 221),
    ("Slow Bicycle Moon", &["Marigold Static"], "Umbrella Weather Report", "Dream Pop", 294),
    ("Seven Quiet Umbrellas", &["Tin Harbour Choir"], "Borrowed Escalators", "Ambient", 412),
    ("Elevator to the Orchard", &["Velvet Tramlines"], "Seventeen Paper Kites", "Funk", 233),
    ("Cassette Weather", &["Velvet Tramlines"], "Seventeen Paper Kites", "Funk", 207),
    ("Static in the Greenhouse", &["Saffron Dialtone"], "Night Bus Botany", "Synthwave", 239),
    ("Half a Map Home", &["Juno Pellworth", "Tin Harbour Choir"], "Postcards to the Attic", "Folk", 258),
    ("Dial Tone Lullaby", &["Tin Harbour Choir"], "Borrowed Escalators", "Ambient", 327),
    ("Harbour Bells at Noon", &["Odd Sock Orchestra"], "Laundry Day Overture", "Jazz", 281),
    ("Paper Boat Committee", &["Velvet Tramlines"], "Seventeen Paper Kites", "Funk", 219),
];

/// An hour listed more often gets more plays.
const HOURS: [u32; 30] = [
    0, 1, 6, 7, 7, 8, 8, 8, 9, 10, 11, 12, 13, 13, 14, 15, 16, 17, 17, 18, 18, 19, 19, 20, 20, 21,
    21, 21, 22, 23,
];

/// The demo needs no settings, so its time zone is always UTC.
pub fn report() -> Report {
    build_report(&plays(), "demo-user", YEAR, Tz::UTC)
}

fn plays() -> Vec<Play> {
    let mut dice = Dice(YEAR as u32);
    let mut plays = Vec::new();
    let new_year = NaiveDate::from_ymd_opt(YEAR, 1, 1).expect("1 January is a real date");
    for date in new_year.iter_days().take(365) {
        // About one quiet day in twenty keeps the longest streak believable.
        let plays_today = if dice.roll(20) == 0 {
            0
        } else {
            1 + dice.roll(8) + dice.roll(8)
        };
        for _ in 0..plays_today {
            // The lower of two rolls makes the first tracks the favourites.
            let track = dice.roll(TRACKS.len()).min(dice.roll(TRACKS.len()));
            let hour = HOURS[dice.roll(HOURS.len())];
            let time = date
                .and_hms_opt(hour, dice.roll(60) as u32, dice.roll(60) as u32)
                .expect("the hour, minute and second are in range");
            let (title, artists, album, genre, seconds) = TRACKS[track];
            // Every name is used once, so names also work as IDs.
            plays.push(Play {
                played_at: time.and_utc(),
                track_id: title.to_string(),
                title: title.to_string(),
                track_artist: artists.join(" & "),
                album_id: album.to_string(),
                album: album.to_string(),
                album_artist: artists[0].to_string(),
                duration_seconds: f64::from(seconds),
                artists: artists
                    .iter()
                    .map(|name| Artist {
                        id: name.to_string(),
                        name: name.to_string(),
                    })
                    .collect(),
                genres: vec![genre.to_string()],
            });
        }
    }
    plays
}

/// A linear congruential generator: the same start always gives the same "random" numbers.
struct Dice(u32);

impl Dice {
    /// Returns a number from 0 up to, but not including, `sides`.
    fn roll(&mut self, sides: usize) -> usize {
        self.0 = self.0.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        // The lowest bits follow a short pattern, so only the higher ones are used.
        (self.0 >> 16) as usize % sides
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn is_the_same_on_every_run() {
        let json = || serde_json::to_string(&report()).unwrap();
        assert_eq!(json(), json());

        // Fixed values also catch a change between two runs of the program.
        let report = report();
        assert_eq!(
            (report.total_plays, report.estimated_minutes),
            (2790, 11482)
        );
    }

    #[test]
    fn fills_every_slide() {
        let report = report();

        assert!(report.estimated_minutes > 0);
        assert_eq!(report.top_songs.len(), 5);
        assert_eq!(report.top_artists.len(), 5);
        assert_eq!(report.top_albums.len(), 5);
        assert_eq!(report.top_genres.len(), 5);
        assert!(report.busiest_day.is_some());
        assert!(report.longest_streak.unwrap().days > 1);
        assert!(report.plays_by_hour.iter().any(|&plays| plays > 0));
        assert!(!report.partial_year);
        assert!(plays().iter().any(|play| play.artists.len() > 1));
    }
}
