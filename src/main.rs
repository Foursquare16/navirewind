mod db;
mod demo;
mod export;
mod server;
mod stats;
mod web;

use std::env;
use std::error::Error;
use std::process::ExitCode;

use jiff::tz::TimeZone;

const DEFAULT_PORT: u16 = 4600;
const DEFAULT_TIME_ZONE: &str = "Asia/Kolkata";

const USAGE: &str = "usage: navirewind <COMMAND>

Commands:
  report --year <YEAR>              print the report as JSON
  serve --year <YEAR>               show the report as slides in the browser
  export --year <YEAR> --out <DIR>  write the slides as files for a static web host
  demo                              show slides with made-up data; needs no database
  demo --out <DIR>                  write the made-up slides as files

Settings come from environment variables:
  DB_PATH  path to a snapshot of navidrome.db
  ND_USER  Navidrome username to report on
  TZ_NAME  time zone name (default: Asia/Kolkata)
  PORT     port for serve and demo (default: 4600)";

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
            let report = load_report(year)?;
            println!("{}", serde_json::to_string_pretty(&report)?);
            Ok(())
        }
        ["serve", "--year", year] => {
            let port = port_setting()?;
            server::serve(&load_report(year)?, port)
        }
        ["export", "--year", year, "--out", folder] => {
            export::export(&load_report(year)?, folder)?;
            println!("Wrote the slides to {folder}");
            println!("They show real listening habits, so check them before you publish them");
            Ok(())
        }
        ["demo"] => server::serve(&demo::report(), port_setting()?),
        ["demo", "--out", folder] => {
            export::export(&demo::report(), folder)?;
            println!("Wrote the demo slides to {folder}");
            println!("All the data in them is made up");
            Ok(())
        }
        _ => Err(USAGE.into()),
    }
}

/// Reads the settings and the snapshot, then builds the report.
fn load_report(year: &str) -> Result<stats::Report, Box<dyn Error>> {
    let year = year
        .parse()
        .map_err(|_| format!("'{year}' is not a valid year"))?;
    let db_path = required_setting("DB_PATH")?;
    let username = required_setting("ND_USER")?;
    let zone_name = match env::var("TZ_NAME") {
        Ok(name) => name,
        Err(env::VarError::NotPresent) => DEFAULT_TIME_ZONE.to_string(),
        Err(error) => return Err(format!("TZ_NAME: {error}").into()),
    };
    let time_zone = TimeZone::get(&zone_name)
        .map_err(|_| format!("TZ_NAME '{zone_name}' is not a known time zone"))?;

    let db = db::open_snapshot(&db_path)?;
    let user = db::find_user(&db, &username)
        .map_err(|e| format!("cannot read {db_path} as a Navidrome database: {e}"))?
        .ok_or_else(|| format!("no Navidrome user named '{username}'"))?;
    let plays = db::load_plays(&db, &user.id).map_err(|e| {
        format!("cannot read plays from {db_path}, which needs Navidrome 0.59.0 or later: {e}")
    })?;
    Ok(stats::build_report(&plays, &user.name, year, &time_zone))
}

fn port_setting() -> Result<u16, String> {
    match env::var("PORT") {
        Ok(port) => port
            .parse()
            .map_err(|_| format!("PORT '{port}' is not a valid port number")),
        Err(env::VarError::NotPresent) => Ok(DEFAULT_PORT),
        Err(error) => Err(format!("PORT: {error}")),
    }
}

fn required_setting(name: &str) -> Result<String, String> {
    match env::var(name) {
        Ok(value) if !value.is_empty() => Ok(value),
        Ok(_) => Err(format!("{name} is empty")),
        Err(error) => Err(format!("{name}: {error}")),
    }
}
