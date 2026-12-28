// Puts the report into the page. One small function per slide.

import { addCopy, find, letters, NO_SPACES, setText } from "./page.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const BLOCKS = 8; // Day blocks for the streak. The last is cut off by the edge of the screen.

export const number = (value) => value.toLocaleString("en");
const playWord = (plays) => (plays === 1 ? "play" : "plays");
export const playCount = (plays) => `${number(plays)} ${playWord(plays)}`;

// Report dates have no time zone, so UTC here keeps them on the same day.
const formatDay = (date) =>
  new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
export const formatDate = (date) => `${formatDay(date)} ${date.slice(0, 4)}`;

/// Empty when the history already ran on 1 January. An older start date says nothing about this year.
export const sinceText = (report) =>
  report.recording_started > `${report.year}-01-01` ? `Recorded since ${formatDate(report.recording_started)}` : "";
export const minutesUnit = (minutes) => `estimated ${minutes === 1 ? "minute" : "minutes"}`;

// 0 becomes "12 am" and 15 becomes "3 pm".
const formatHour = (hour) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

/// Fills every slide that has data and returns their ids, in page order.
export function fillSlides(report) {
  setText(".owner", `${report.username}’s`);
  setText(".year", String(report.year));
  setText(".since", sinceText(report));

  fillMinutes(report);
  fillSongs(report.top_songs);
  if (report.top_artists.length > 0) fillArtists(report.top_artists);
  fillAlbums(report.top_albums);
  fillGenres(report.top_genres);
  fillDays(report.busiest_day, report.longest_streak);
  fillHours(report.plays_by_hour);
  fillSummary(report);

  const hasData = {
    songs: report.top_songs.length > 0,
    artist: report.top_artists.length > 0,
    albums: report.top_albums.length > 0,
    genres: report.top_genres.length > 0,
  };
  return ["intro", "minutes", "songs", "artist", "albums", "genres", "days", "hours", "summary"].filter(
    (id) => hasData[id] !== false,
  );
}

function setPlays(parent, plays) {
  setText(".plays b", number(plays), parent);
  setText(".plays span", playWord(plays), parent);
}

function fillMinutes({ estimated_minutes: minutes, total_plays: plays }) {
  setText("#minutes .amount", number(minutes));
  setText("#minutes .unit", minutesUnit(minutes));
  setText("#minutes .plays", playCount(plays));

  // Each wheel is a column of digits that ends on the right one. Those further right turn more,
  // up to three times: a very tall column is slow to draw on a phone.
  const digits = String(minutes).padStart(3, "0");
  const wheels = find("#minutes .wheels");
  wheels.style.setProperty("--count", digits.length);
  [...digits].forEach((digit, index) => {
    const last = Math.min(index + 1, 3) * 10 + Number(digit);
    const wheel = document.createElement("span");
    const column = document.createElement("span");
    column.textContent = Array.from({ length: last + 1 }, (_, turn) => turn % 10).join("\n");
    column.style.setProperty("--last", last);
    // Zeros in front of the number are there, but faint, as on a real counter.
    wheel.classList.toggle("unused", index < digits.length - String(minutes).length);
    wheel.append(column);
    wheels.append(wheel);
  });
}

function fillSongs(songs) {
  songs.forEach((song, index) => {
    const row = addCopy(index === 0 ? "first-song" : "song", find("#songs ol"));
    fillRow(row, song, index);
  });
}

function fillArtists([first, ...others]) {
  if (others.length > 0) setText("#artist h2", "Your top artists");
  setText("#artist .sticker .name", first.name);
  if (NO_SPACES.test(first.name)) {
    // On one line, more than 12 letters would be small. This lets the name break into several.
    const widths = first.name.split(/\s+/).map((word) => Math.min(letters(word), NO_SPACES.test(word) ? 12 : Infinity));
    find("#artist .sticker .name").style.setProperty("--longest-word", Math.max(...widths, 1));
  }
  setPlays(find("#artist .sticker"), first.plays);
  others.forEach((artist, index) => {
    const strip = addCopy("artist-strip", find("#artist ol"));
    setText(".rank", String(index + 2), strip);
    setText(".name", artist.name, strip);
    setPlays(strip, artist.plays);
  });
}

function fillAlbums(albums) {
  albums.forEach((album, index) => fillRow(addCopy("album", find("#albums ol")), album, index));
}

function fillRow(row, item, index) {
  setText(".rank", String(index + 1), row);
  setText(".name", item.name, row);
  setText(".by", item.artist || "Unknown artist", row);
  setPlays(row, item.plays);
}

function fillGenres(genres) {
  for (const genre of genres) {
    const row = addCopy("genre", find("#genres ol"));
    row.dataset.share = genre.plays / genres[0].plays; // The tape is pulled out this far.
    setText(".name", genre.name, row);
    setText(".plays", playCount(genre.plays), row);
  }
}

function fillDays(busiest, streak) {
  const [day, month] = formatDay(busiest.date).split(" ");
  setText("#days .date b", day);
  setText("#days .date span", month);
  setText("#days .calendar .plays", playCount(busiest.plays));

  const dates = streak.days === 1 ? formatDay(streak.start) : `${formatDay(streak.start)} to ${formatDay(streak.end)}`;
  setText("#days .streak b", number(streak.days));
  setText("#days .streak span", streak.days === 1 ? "day" : "days in a row");
  setText("#days .streak-dates", dates);

  const blocks = find("#days .blocks");
  blocks.dataset.more = streak.days >= BLOCKS; // The tape runs on past the last block.
  for (let index = 0; index < Math.min(streak.days, BLOCKS); index += 1) {
    const block = document.createElement("i");
    block.textContent = new Date(new Date(streak.start).getTime() + index * DAY_MS).getUTCDate();
    blocks.append(block);
  }
}

function fillHours(playsByHour) {
  const most = Math.max(...playsByHour);
  const peak = playsByHour.indexOf(most);
  const [start, end] = [formatHour(peak), formatHour((peak + 1) % 24)];
  setText("#hours .peak", `You played the most between ${start} and ${end}: ${playCount(most)}.`);

  playsByHour.forEach((plays, hour) => {
    const pillar = document.createElement("i");
    pillar.style.setProperty("--share", plays / most);
    pillar.classList.toggle("highest", hour === peak);
    find("#hours .pillars").append(pillar);
  });
  find("#hours .rider").style.setProperty("--hour", peak);
  setText("#hours .rider span", start);
}

function fillSummary(report) {
  setText("#summary h2", `${report.username}’s ${report.year} in music`);
  const rows = [
    ["Estimated minutes", number(report.estimated_minutes)],
    ["Plays", number(report.total_plays)],
    ["Top song", report.top_songs[0]?.name],
    ["Top artist", report.top_artists[0]?.name],
    ["Top album", report.top_albums[0]?.name],
    ["Top genre", report.top_genres[0]?.name],
  ];
  for (const [label, value] of rows) {
    if (!value) continue;
    const row = document.createElement("div");
    row.append(document.createElement("dt"), document.createElement("dd"));
    find("#summary dl").append(row);
    setText("dt", label, row);
    setText("dd", value, row);
  }
}
