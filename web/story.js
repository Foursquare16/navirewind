// Fills the slides in index.html from report.json and moves between them.

const find = (selector) => document.querySelector(selector);

// Names come from file tags, so they are only ever added as text, never as HTML.
function setText(selector, text) {
  for (const element of document.querySelectorAll(selector)) {
    element.textContent = text;
    if (element.classList.contains("fit")) measure(element);
  }
}

// Gives style.css what it needs to size large text.
function measure(element) {
  const words = element.textContent.split(/\s+/);
  element.style.setProperty("--length", element.textContent.length);
  element.style.setProperty("--longest-word", Math.max(...words.map((word) => word.length)));
}

function addElement(parent, tag, text = "") {
  const element = document.createElement(tag);
  element.dir = "auto"; // Lets Arabic and Hebrew names run right to left.
  element.textContent = text;
  parent.append(element);
  return element;
}

const number = (value) => value.toLocaleString("en");
const playCount = (plays) => `${number(plays)} ${plays === 1 ? "play" : "plays"}`;

// Report dates have no time zone, so UTC here keeps them on the same day.
const formatDay = (date) =>
  new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const formatDate = (date) => `${formatDay(date)} ${date.slice(0, 4)}`;

// 0 becomes "12 am" and 15 becomes "3 pm".
const formatHour = (hour) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

function showMessage(title, detail) {
  setText("#message h1", title);
  setText("#message p", detail);
}

function fillList(slide, items) {
  const list = find(`${slide} ol`);
  for (const item of items) {
    const row = addElement(list, "li");
    addElement(row, "span", item.name).className = "name";
    if (item.artist !== undefined) {
      addElement(row, "span", item.artist || "Unknown artist").className = "by";
    }
    addElement(row, "span", playCount(item.plays)).className = "plays";
  }
}

function fillHours(playsByHour) {
  const most = Math.max(...playsByHour);
  const peak = playsByHour.indexOf(most);
  setText(
    "#hours .peak",
    `You played the most between ${formatHour(peak)} and ${formatHour((peak + 1) % 24)}: ${playCount(most)}.`,
  );
  playsByHour.forEach((plays, hour) => {
    const bar = addElement(find("#hours .chart"), "span");
    bar.style.setProperty("--share", plays / most);
    bar.classList.toggle("peak-bar", hour === peak);
  });
}

function fillSummary(report) {
  const rows = [
    ["Estimated minutes", number(report.estimated_minutes)],
    ["Plays", number(report.total_plays)],
    ["Top song", report.top_songs[0]?.name],
    ["Top artist", report.top_artist?.name],
    ["Top album", report.top_albums[0]?.name],
    ["Top genre", report.top_genres[0]?.name],
  ];
  for (const [label, value] of rows) {
    if (value) {
      const row = addElement(find("#summary dl"), "div");
      addElement(row, "dt", label);
      addElement(row, "dd", value);
    }
  }
}

// Fills every slide and returns the ones that have data, in page order.
function fillSlides(report) {
  setText(".owner", `${report.username}’s`);
  setText(".year", report.year);
  setText(".since", report.partial_year ? `Recorded since ${formatDate(report.recording_started)}` : "");

  setText("#time .minutes", number(report.estimated_minutes));
  setText("#time .minutes + .unit", `estimated ${report.estimated_minutes === 1 ? "minute" : "minutes"}`);
  setText("#time .plays", playCount(report.total_plays));

  fillList("#songs", report.top_songs);
  fillList("#albums", report.top_albums);
  fillList("#genres", report.top_genres);
  document.querySelectorAll("#genres li").forEach((row, index) => {
    const bar = addElement(row, "span");
    bar.className = "bar";
    bar.style.setProperty("--share", report.top_genres[index].plays / report.top_genres[0].plays);
  });

  if (report.top_artist) {
    setText("#artist .name", report.top_artist.name);
    setText("#artist .plays", playCount(report.top_artist.plays));
  }

  const { busiest_day: busiest, longest_streak: streak } = report;
  setText("#days .busiest", formatDay(busiest.date));
  setText("#days .busiest-plays", playCount(busiest.plays));
  setText("#days .streak", streak.days);
  setText("#days .streak + .unit", streak.days === 1 ? "day" : "days in a row");
  setText("#days .streak-dates", streak.days === 1 ? formatDay(streak.start) : `${formatDay(streak.start)} to ${formatDay(streak.end)}`);

  fillHours(report.plays_by_hour);
  fillSummary(report);

  const hasData = {
    songs: report.top_songs.length > 0,
    artist: report.top_artist !== null,
    albums: report.top_albums.length > 0,
    genres: report.top_genres.length > 0,
  };
  return [...document.querySelectorAll("section:not(#message)")].filter(
    (slide) => hasData[slide.id] !== false,
  );
}

function startStory(slides) {
  let current = 0;

  function show(index) {
    if (index < 0 || index >= slides.length) return;
    slides[current].hidden = true;
    slides[index].hidden = false;
    current = index;
    setText("#position", `${index + 1} of ${slides.length}`);
    find("#back").disabled = index === 0;
    setText("#next", index === slides.length - 1 ? "Rewind" : "Next");

    // The tape winds from the left reel to the right one.
    const progress = index / (slides.length - 1);
    const [left, right] = document.querySelectorAll(".reel");
    left.style.setProperty("--tape-share", 1 - progress);
    right.style.setProperty("--tape-share", progress);
    window.scrollTo(0, 0);
  }

  find("#back").addEventListener("click", () => show(current - 1));
  // On the last slide this button is "Rewind", which goes back to the start.
  find("#next").addEventListener("click", () => show((current + 1) % slides.length));
  document.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") show(current + 1);
    if (event.key === "ArrowLeft") show(current - 1);
  });

  find("#message").hidden = true;
  find("nav").hidden = false;
  show(0);
}

try {
  const response = await fetch("report.json");
  if (!response.ok) throw new Error(`report.json: ${response.status}`);
  const report = await response.json();
  document.title = `${report.username}’s ${report.year} in music`;

  if (report.total_plays > 0) {
    startStory(fillSlides(report));
  } else if (report.recording_started) {
    showMessage(
      `No plays in ${report.year}`,
      `${report.username}’s history starts on ${formatDate(report.recording_started)}. Try another year.`,
    );
  } else {
    showMessage("No plays yet", `Play some music as ${report.username}, then take a new snapshot.`);
  }
} catch (error) {
  console.error(error);
  showMessage("Your year did not load", "Check that navirewind is still running, then reload this page.");
}
