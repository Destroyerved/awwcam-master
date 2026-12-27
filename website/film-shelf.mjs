// The looks on the website come from the same film data as the apps, so they can't get out of step.
const ACRONYMS = new Set(['CCD', 'JPEG']);

/** "POCKET COLOR" in the film data reads "Pocket Color" on the page, like in the apps. */
export function lookTitle(name) {
  return name
    .split(' ')
    .map((word) => (ACRONYMS.has(word) ? word : word.toLowerCase().replace(/(^|-)[a-z]/g, (start) => start.toUpperCase())))
    .join(' ');
}

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

/** The strip of small pictures on the camera at the top of the page. */
export function lookStrip(films) {
  return films
    .map((film) => {
      const name = escape(lookTitle(film.name));
      return `<label><input type="radio" name="look" value="${film.id}" data-name="${name}"${film.id === 'film-11' ? ' checked' : ''}><img src="images/looks/${film.id}.webp" width="360" height="360" alt="" draggable="false"><span>${name}</span></label>`;
    })
    .join('\n          ');
}

/** Every look with its picture and one line about it. */
export function filmShelf(films) {
  return films
    .map((film) => {
      const name = escape(lookTitle(film.name));
      return `<li><a href="app/?demo=1&amp;look=${film.id}">
          <span class="pair"><img src="images/shelf/table-${film.id}.webp" width="440" height="550" loading="lazy" alt="A pink camera, cherries and a disco ball in the look ${name}"><img src="images/shelf/street-${film.id}.webp" width="440" height="550" loading="lazy" alt="Two vending machines at night in the look ${name}"></span>
          <b>${name}</b><small>${escape(film.description)}</small></a></li>`;
    })
    .join('\n        ');
}
