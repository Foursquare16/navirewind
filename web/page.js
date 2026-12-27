// Small helpers for finding elements and putting text into them.

export const find = (selector, parent = document) => parent.querySelector(selector);
export const findAll = (selector, parent = document) => [...parent.querySelectorAll(selector)];

/// Chinese and Japanese are written without spaces, so a line can end after any letter.
export const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

// Capitals and Arabic letters differ in width, so words are measured instead of counted.
const ruler = document.createElement("canvas").getContext("2d");

/// The width of a word in average letters of the bold font.
export function letters(word) {
  ruler.font = "800 100px 'Google Sans Flex', sans-serif";
  return ruler.measureText(word).width / 58;
}

/// Names come from file tags, so they are only ever added as text, never as HTML.
export function setText(selector, text, parent = document) {
  for (const element of findAll(selector, parent)) {
    element.textContent = text;
    element.dir = "auto"; // Lets Arabic and Hebrew names run right to left.
    // Lets the CSS shrink large text to fit its longest word and its whole length.
    const words = element.textContent.split(/\s+/);
    element.style.setProperty("--length", Math.max(element.textContent.length, 1));
    element.style.setProperty("--longest-word", Math.max(...words.map(letters), 1));
  }
}

/// Fills every element that has a data-copy with a copy of the template of that name.
export function copyTemplates(parent = document) {
  for (const place of findAll("[data-copy]", parent)) {
    const copy = find(`#${place.dataset.copy}`).content.cloneNode(true);
    copyTemplates(copy);
    place.append(copy);
  }
}

/// Adds one copy of a template with a single element in it, and returns that element.
export function addCopy(template, parent) {
  parent.append(find(`#${template}`).content.cloneNode(true));
  return parent.lastElementChild;
}
