mod db;
mod stats;

use std::env;
use std::error::Error;
use std::process::ExitCode;

use chrono_tz::Tz;

const USAGE: &str = "usage: navirewind report --year <YEAR>

Settings come from environment variables:
  DB_PATH  path to a snapshot of navidrome.db
  ND_USER  Navidrome username to report on
  TZ_NAME  time zone name (default: Asia/Kolkata)";

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("error: {error}");
            ExitCode::FAILURE
        }
    }
}

fn run() -> Result<(), Box<dyn Error>> {
    let args: Vec<String> = env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args.as_slice() {
        ["report", "--year", year] => {
            let year = year
                .parse()
                .map_err(|_| format!("'{year}' is not a valid year"))?;
            let report = load_report(year)?;
            println!("{}", serde_json::to_string_pretty(&report)?);
            Ok(())
        }
        _ => Err(USAGE.into()),
    }
}

/// Reads the settings and the snapshot, then builds the report.
fn load_report(year: i32) -> Result<stats::Report, Box<dyn Error>> {
    let db_path = required_setting("DB_PATH")?;
    let username = required_setting("ND_USER")?;
    let time_zone = match env::var("TZ_NAME") {
        Ok(name) => name
            .parse()
            .map_err(|_| format!("TZ_NAME '{name}' is not a known time zone"))?,
        Err(env::VarError::NotPresent) => Tz::Asia__Kolkata,
        Err(error) => return Err(format!("TZ_NAME: {error}").into()),
    };

    let db = db::open_snapshot(&db_path)?;
    let user = db::find_user(&db, &username)
        .map_err(|e| format!("cannot read {db_path} as a Navidrome database: {e}"))?
        .ok_or_else(|| format!("no Navidrome user named '{username}'"))?;
    let plays = db::load_plays(&db, &user.id)?;
    Ok(stats::build_report(&plays, &user.name, year, time_zone))
}

fn required_setting(name: &str) -> Result<String, String> {
    match env::var(name) {
        Ok(value) if !value.is_empty() => Ok(value),
        Ok(_) => Err(format!("{name} is empty")),
        Err(error) => Err(format!("{name}: {error}")),
    }
}
