// The camera at the top of the page: pick a look, press the shutter, keep the prints.
const camera = document.querySelector('.camera');
const shot = camera.querySelector('.shot');
const lookName = camera.querySelector('.look-name');
const flash = camera.querySelector('.flash');
const prints = document.querySelector('.prints');
const strip = camera.querySelector('.strip');

const SCENES = {
  table: 'A pink camera, cherries and a disco ball',
  street: 'Two vending machines at night',
};
let scene = 'table';

const look = () => camera.elements.look;
const chosen = () => camera.querySelector('[name=look]:checked');
const picture = (id, of = scene) => `images/shot/${of}-${id}.webp`;

const today = new Date();
camera.querySelector('.stamp').textContent = `'${[today.getFullYear() % 100, today.getMonth() + 1, today.getDate()]
  .map((number) => String(number).padStart(2, '0'))
  .join(' ')}`;

function replay(element) {
  element.classList.remove('on');
  void element.offsetWidth; // starts the animation again
  element.classList.add('on');
}

function show({ quiet = false } = {}) {
  const { value, dataset } = chosen();
  shot.src = picture(value);
  shot.alt = `${SCENES[scene]} in the look ${dataset.name}`;
  if (quiet) return;
  lookName.textContent = dataset.name;
  replay(lookName);
}

function centerLook(behavior) {
  const tile = chosen().parentElement;
  strip.scrollTo({ left: tile.offsetLeft - strip.offsetLeft - (strip.clientWidth - tile.clientWidth) / 2, behavior });
}

function print(id, name, of, isNew) {
  const PLACES = [[13, -7], [36, 4], [60, -3], [84, 6]];
  const taken = [...prints.children].map((one) => Number(one.dataset.place));
  // A free place, or the one that has been there longest
  const place = PLACES.findIndex((_, index) => !taken.includes(index));
  const oldest = place < 0 ? prints.firstElementChild : null;
  const index = oldest ? Number(oldest.dataset.place) : place;
  oldest?.remove();

  const link = document.createElement('a');
  link.className = isNew ? 'print new' : 'print';
  link.href = picture(id, of);
  link.download = `awwcam-${name.toLowerCase().replaceAll(' ', '-')}.webp`;
  link.title = 'Keep this photo';
  link.dataset.place = index;
  link.style.cssText = `left: ${PLACES[index][0]}%; top: calc(100% - 46px); --turn: ${PLACES[index][1]}deg`;
  const image = new Image();
  image.src = link.href;
  image.alt = isNew ? 'Your photo, in the look' : '';
  const caption = document.createElement('span');
  caption.textContent = name;
  link.append(image, caption);
  prints.append(link);
}

camera.addEventListener('submit', (event) => event.preventDefault());
camera.addEventListener('change', () => {
  show();
  centerLook('smooth');
});
camera.querySelector('.shutter').addEventListener('click', () => {
  replay(flash);
  const { value, dataset } = chosen();
  print(value, dataset.name, scene, true);
});
camera.querySelector('.flip').addEventListener('click', () => {
  scene = scene === 'table' ? 'street' : 'table';
  show({ quiet: true });
});

// Hold the button to see the scene the way the camera saw it
const compare = camera.querySelector('.compare');
const plain = () => {
  shot.src = picture('none');
  lookName.classList.remove('on');
};
for (const start of ['pointerdown', 'keydown']) compare.addEventListener(start, (event) => event.key !== 'Tab' && plain());
for (const end of ['pointerup', 'pointercancel', 'pointerleave', 'keyup', 'blur']) compare.addEventListener(end, () => show({ quiet: true }));
compare.addEventListener('contextmenu', (event) => event.preventDefault());

// Swipe the picture to change the look, like in the app
let from = null;
const screen = camera.querySelector('.screen');
screen.addEventListener('pointerdown', (event) => (from = event.clientX));
screen.addEventListener('pointerup', (event) => {
  const moved = event.clientX - (from ?? event.clientX);
  from = null;
  if (Math.abs(moved) < 40) return;
  const all = [...look()];
  const next = all[(all.indexOf(chosen()) + (moved < 0 ? 1 : -1) + all.length) % all.length];
  next.checked = true;
  show();
  centerLook('smooth');
});
shot.draggable = false;
screen.style.touchAction = 'pan-y';

print('film-08', 'Party Flash', 'table', false);
print('film-10', 'Neon Night 800', 'street', false);
print('film-16', 'Golden 70s', 'table', false);
centerLook('instant');
