'use client';

import type Lenis from 'lenis';
import { useCallback, useEffect, useRef, useState } from 'react';
import { lookById, lookTitle } from '@/lib/film/looks';
import { LINKS, REPO } from '@/lib/links';
import { STICKER_NAMES, STICKERS, type StickerId } from '@/lib/stickers';
import { BODY_COLORS, type BodyColor } from '@/lib/stage/digicam';
import type { Marks, Stage } from '@/lib/stage/stage';
import { CHARM_NAMES, CHARMS, type CharmId } from '@/lib/stage/strap';
import { Booth } from './booth';
import { Dock } from './dock';
import { Sticker, Undo } from './icons';
import { PhoneCode } from './phone-code';
import { Roll, ROLL_SIZE, type Shot } from './roll';

/** The looks you fly through, and whether it's night in the picture. */
const TOUR = [
  ['film-08', 0], ['ccd-01', 0], ['film-16', 0], ['film-09', 0],
  ['film-10', 1], ['ccd-04', 1], ['film-14', 1], ['film-12', 1],
  ['film-11', 0],
] as const;

const OPENING = 'film-17';

const PHONE_STEPS = [
  ['Swipe for a look', 'The camera is open the second the app is. Swipe the picture and it changes, before you shoot.'],
  ['Change your mind later', 'Every photo keeps its original. Give it another look or a date stamp as often as you want.'],
  ['Post it anywhere', "Photos and videos land in your phone's own gallery. No account, no ads, no upload."],
] as const;

export function Experience({ version }: { version: string | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage>(null);
  const tray = useRef<HTMLAnchorElement>(null);
  const [lookId, setLookId] = useState(OPENING);
  const [place, setPlace] = useState({ tour: -1, head: false, phone: 0, covered: false });
  const [shots, setShots] = useState<Shot[]>([]);
  const [note, setNote] = useState('');
  const [flashes, setFlashes] = useState(0);
  const [changes, setChanges] = useState(0);
  const [body, setBody] = useState<BodyColor>('pink');
  const [sticker, setSticker] = useState<StickerId>('heart');
  const [stuck, setStuck] = useState(0);
  const [charm, setCharm] = useState<CharmId>('star');
  const [lashes, setLashes] = useState(false);
  const look = lookById(lookId);
  const shooting = useRef(false);
  const count = useRef(0);

  const pickLook = useCallback((id: string, direction: 1 | -1 = 1) => {
    setLookId(id);
    setChanges((n) => n + 1);
    stage.current?.setLook(id, direction);
  }, []);

  const shoot = useCallback(() => {
    const now = stage.current;
    if (!now || shooting.current) return;
    if (count.current >= ROLL_SIZE) {
      setNote('Your roll is full. Save it at the end of the page, or start a new one.');
      return;
    }
    shooting.current = true;
    setTimeout(() => (shooting.current = false), 450);
    count.current++;
    const photo = now.shoot();
    setFlashes((n) => n + 1);
    photo.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const add = () => setShots((all) => [...all, { id: Date.now(), url, canvas: photo, look: photo.dataset.look ?? '' }]);
        fly(url, photo.width / photo.height, tray.current, add);
      },
      'image/jpeg',
      0.9
    );
    photo.dataset.look = document.documentElement.dataset.lookName;
  }, []);
  /** What the visitor picked, for a stage that's ready later than they are */
  const picked = useRef(() => {});
  const shootRef = useRef(shoot);
  useEffect(() => {
    shootRef.current = shoot;
  }, [shoot]);

  useEffect(() => {
    document.documentElement.dataset.lookName = lookTitle(look);
  }, [look]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(''), 4500);
    return () => clearTimeout(timer);
  }, [note]);

  // The stage: created once, then told where the page is
  useEffect(() => {
    const target = canvas.current!;
    const root = document.documentElement;
    let gone = false;
    let marks: Marks | null = null;
    let tour = -1;

    const vh = () => target.clientHeight;
    const update = () => {
      if (!marks) return;
      const y = window.scrollY;
      const h = window.innerHeight;
      const covers = ({ top, bottom }: { top: number; bottom: number }) => y >= top - 1 && y + h <= bottom + 1;
      stage.current?.setRunning(!document.hidden && !covers(marks.booth) && !covers(marks.roll));

      const start = marks.looks.top + vh() * 0.66;
      const end = marks.looks.bottom - vh() * 1.45;
      const at = (y - start) / (end - start);
      const nextTour = at < 0 ? -1 : at >= 1 ? TOUR.length : Math.floor(at * TOUR.length);
      if (nextTour !== tour) {
        const step = TOUR[Math.min(Math.max(nextTour, 0), TOUR.length - 1)];
        stage.current?.setNight(step[1] === 1);
        if (nextTour >= 0 && nextTour < TOUR.length) pickLook(step[0], nextTour > tour ? 1 : -1);
        tour = nextTour;
      }
      const head = y > marks.looks.top - vh() * 0.16 && y < marks.looks.top + vh() * 0.34;
      const from = marks.phone.top + vh() * 0.5;
      const step = (marks.phone.bottom - vh() - from) / 3;
      const phone = Math.min(2, Math.max(0, Math.floor((y - from + step * 0.05) / step)));
      const middle = y + h * 0.62;
      const covered = [marks.booth, marks.roll].some(({ top, bottom }) => middle > top && middle < bottom);
      setPlace((old) => (old.tour === nextTour && old.head === head && old.phone === phone && old.covered === covered ? old : { tour: nextTour, head, phone, covered }));
    };

    const measure = () => {
      const found: Record<string, { top: number; bottom: number }> = {};
      for (const element of document.querySelectorAll<HTMLElement>('[data-mark]')) {
        const { top, bottom } = element.getBoundingClientRect();
        found[element.dataset.mark!] = { top: top + window.scrollY, bottom: bottom + window.scrollY };
      }
      marks = found as Marks;
      stage.current?.resize(target.clientWidth, target.clientHeight);
      const side = (name: string) => document.querySelector<HTMLElement>(`[data-mark=${name}] .side`)!;
      const h = window.innerHeight;
      const top = (name: string) => side(name).offsetTop - 14;
      stage.current?.setMarks(
        marks,
        { hero: [side('hero').getBoundingClientRect().bottom + window.scrollY + 14, h - 110], style: [18, top('style')], phone: [18, top('phone')], get: [18, top('get')] },
        target.clientHeight
      );
      update();
    };

    let losses = 0;
    const start = async () => {
      const before = losses;
      const font = getComputedStyle(root).getPropertyValue('--font-display');
      // The list ends with a stand-in made from Arial, which phones don't have. Waiting for it would fail there.
      const lettering = document.fonts.load(`800 20px ${font.split(',')[0]}`).catch(() => {});
      const [{ Stage: StageClass }] = await Promise.all([import('@/lib/stage/stage'), lettering]);
      if (gone) return;
      try {
        const made = await StageClass.create(target, {
          font,
          still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          events: {
            onTone: (tone) => (root.dataset.tone = tone),
            onStickers: setStuck,
            onShutter: () => shootRef.current(),
            onReady: () => (root.dataset.stage = 'on'),
          },
        });
        if (gone || losses > before) return made.dispose();
        stage.current = made;
        picked.current();
        tour = -2;
        measure();
      } catch (error) {
        // Without WebGL the page stays a normal page with a picture
        if (losses > before) return;
        console.warn(error);
        root.dataset.stage = 'off';
      }
    };
    void start();

    // Phones that run out of memory take the graphics away from a page, and give them back later
    const onLost = (event: Event) => {
      event.preventDefault();
      losses++;
      stage.current?.dispose();
      stage.current = null;
      setStuck(0);
      if (losses < 3) delete root.dataset.stage;
      else root.dataset.stage = 'off';
    };
    const onRestored = () => {
      if (losses < 3) void start();
    };
    target.addEventListener('webglcontextlost', onLost);
    target.addEventListener('webglcontextrestored', onRestored);

    const observer = new ResizeObserver(measure);
    observer.observe(target);
    observer.observe(document.body);
    window.addEventListener('scroll', update, { passive: true });
    document.addEventListener('visibilitychange', update);

    return () => {
      gone = true;
      observer.disconnect();
      target.removeEventListener('webglcontextlost', onLost);
      target.removeEventListener('webglcontextrestored', onRestored);
      window.removeEventListener('scroll', update);
      document.removeEventListener('visibilitychange', update);
      stage.current?.dispose();
      stage.current = null;
    };
  }, [pickLook]);

  // The wheel of a mouse moves in steps, so the page glides from one to the next. Fingers already scroll smoothly.
  const glide = useRef<Lenis>(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches) return;
    let gone = false;
    void import('lenis').then(({ default: Glide }) => {
      if (!gone) glide.current = new Glide({ autoRaf: true, lerp: 0.13 });
    });
    return () => {
      gone = true;
      glide.current?.destroy();
      glide.current = null;
    };
  }, []);

  // A link to another part of the page is a flash and you're there, instead of a race through everything in between
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || !(event.target as HTMLElement).closest?.('a[href^="#"]')) return;
      setFlashes((n) => n + 1);
      glide.current?.stop();
      glide.current?.start();
      // The browser has jumped by then
      requestAnimationFrame(() => stage.current?.land());
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  // Arrow keys change the look, like a swipe in the app
  const arrows = useRef<(by: 1 | -1) => void>(() => {});
  useEffect(() => {
    arrows.current = (by) => document.querySelector<HTMLButtonElement>(`.dock-looks .round:${by > 0 ? 'last' : 'first'}-child`)?.click();
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if ((event.target as HTMLElement).closest?.('input, select, textarea, [popover]')) return;
      if (event.key === 'ArrowRight') arrows.current(1);
      if (event.key === 'ArrowLeft') arrows.current(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The sticker in your hand is only there in the part where you decorate
  const [styling, setStyling] = useState(false);
  useEffect(() => {
    const section = document.querySelector('[data-mark=style]')!;
    const observer = new IntersectionObserver(([entry]) => setStyling(entry.isIntersecting), { rootMargin: '-45% 0px -45% 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);
  useEffect(() => stage.current?.setSticker(styling ? sticker : null), [styling, sticker]);
  useEffect(() => stage.current?.setLeft(ROLL_SIZE - shots.length), [shots.length]);

  useEffect(() => {
    picked.current = () => {
      const now = stage.current!;
      now.setLook(lookId);
      now.setColor(body);
      now.setCharm(charm);
      now.setLashes(lashes);
      now.setSticker(styling ? sticker : null);
    };
  });

  const clear = () => {
    for (const { url } of shots) URL.revokeObjectURL(url);
    count.current = 0;
    setShots([]);
  };

  const inTour = place.tour >= 0 && place.tour < TOUR.length;

  return (
    <>
      <canvas ref={canvas} className="stage" aria-hidden="true" />
      <header className="top">
        <a className="brand" href="#top"><img src="/icon.svg" alt="" width="38" height="38" />awwcam</a>
        <a className="btn btn-white" href="#get">Get the app</a>
      </header>

      <main id="top">
        <section className="hero" data-mark="hero">
          <div className="side">
            <h1>Your phone, <br />but it&apos;s 2005.</h1>
            <p>Awwcam is a free camera app with 18 digicam and film looks. This whole page runs on them, so change the look and watch.</p>
            <p className="buttons"><a className="btn btn-pink" href="#get">Get the app</a><a className="btn btn-line" href="#booth">Photobooth</a></p>
          </div>
          <i className="focus" aria-hidden="true" />
          <img className="plan-b" src="/scenes/table.webp" width="1600" height="1600" alt="A pink camera, cherries and a disco ball" loading="lazy" />
        </section>

        <section className="tour" data-mark="looks" data-phase={inTour ? 'in' : place.head ? 'head' : undefined}>
          <div className="pin">
            <div className="tour-head">
              <h2>What you see is what you get</h2>
              <p>The look is already on the screen while you shoot, so there&apos;s nothing to fix later.</p>
            </div>
            <div className="tour-look" key={look.id}>
              <h3><span>{lookTitle(look)}</span></h3>
              <p>{look.description}</p>
            </div>
            <p className="tour-hint">Hold the picture to see it without the look</p>
          </div>
        </section>

        <section className="style" data-mark="style">
          <div className="pin">
            <div className="side">
              <h2>Make it yours</h2>
              <p>Pick a sticker and tap the camera to stick it on. Drag to turn it around.</p>
              <div className="controls">
                <fieldset className="stickers">
                  <legend>Sticker</legend>
                  {STICKERS.map((id) => (
                    <label key={id}>
                      <input type="radio" name="sticker" checked={sticker === id} onChange={() => setSticker(id)} aria-label={STICKER_NAMES[id]} />
                      <span><Sticker id={id} /></span>
                    </label>
                  ))}
                </fieldset>
                <p className="stick-row">
                  <button type="button" className="btn btn-plum" onClick={() => stage.current?.stickAnywhere()}>Stick it on</button>
                  <button type="button" className="round" disabled={!stuck} onClick={() => stage.current?.removeSticker()} aria-label="Peel off the last sticker"><Undo /></button>
                </p>
                <fieldset className="swatches">
                  <legend>Camera</legend>
                  {BODY_COLORS.map(({ id, name, color }) => (
                    <label key={id}>
                      <input type="radio" name="body" checked={body === id} onChange={() => { setBody(id); stage.current?.setColor(id); }} aria-label={name} />
                      <span style={{ background: color }} />
                    </label>
                  ))}
                </fieldset>
                <fieldset className="chips">
                  <legend>Charm</legend>
                  {CHARMS.map((id) => (
                    <label key={id}>
                      <input type="radio" name="charm" checked={charm === id} onChange={() => { setCharm(id); stage.current?.setCharm(id); }} />
                      <span>{CHARM_NAMES[id]}</span>
                    </label>
                  ))}
                  <label>
                    <input type="checkbox" checked={lashes} onChange={(event) => { setLashes(event.target.checked); stage.current?.setLashes(event.target.checked); }} />
                    <span>Lashes</span>
                  </label>
                </fieldset>
              </div>
            </div>
          </div>
        </section>

        <Booth />

        <section className="pocket" data-mark="phone">
          <div className="pin">
            <div className="side">
              <h2>It all fits in your phone</h2>
              <ol>
                {PHONE_STEPS.map(([title, text], index) => (
                  <li key={title} data-on={place.phone === index || undefined}>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </li>
                ))}
              </ol>
            </div>
            <img className="plan-b plan-b-phone" src="/app/swipe.webp" alt="The camera of the app, with a row of looks" loading="lazy" />
          </div>
        </section>

        <Roll shots={shots} onClear={clear} />

        <section id="get" className="get" data-mark="get">
          <div className="side">
            <h2>Now shoot with the real one</h2>
            <dl>
              <div>
                <dt>Android</dt>
                <dd>
                  <a className="btn btn-pink" href={LINKS.android}>Download for Android</a>
                  <p>{version ? `Version ${version}, for` : 'For'} Android 8 or newer. Your phone asks once if it may install an app from your browser.</p>
                </dd>
              </div>
              <div>
                <dt>iPhone</dt>
                <dd>
                  <a className="btn btn-white" href={LINKS.app}>Open the web app</a>
                  <p>Open it in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>. It even works offline.</p>
                </dd>
              </div>
            </dl>
            <PhoneCode />
          </div>
          <footer>
            <p>Made by <a href={REPO.replace('/awwcam-master', '')}>Ved Sharma</a> and <a href="https://github.com/harsheellhu">Harsheell</a>. <a href={REPO}>Source code</a>, <a href={LINKS.guide}>guide</a>, <a href={LINKS.releases}>all versions</a>.</p>
            <p>The camera on this page is a 3D model, and the scenes on its screen are computer-made. The looks are the real ones.</p>
          </footer>
        </section>
      </main>

      <Dock look={look} hidden={place.covered} left={ROLL_SIZE - shots.length} prints={shots.map(({ url }) => url)} tray={tray} onLook={pickLook} onShoot={shoot} />
      {changes > 0 && !inTour && !place.covered && <p className="look-name" key={`name-${changes}`} aria-hidden="true">{lookTitle(look)}</p>}
      <p className="note" role="status" data-on={note ? true : undefined}>{note}</p>
      {flashes > 0 && <span className="page-flash" key={`flash-${flashes}`} aria-hidden="true" />}
    </>
  );
}

/** A fresh print pops up in the middle and drops onto the pile next to the shutter. */
function fly(url: string, ratio: number, tray: HTMLElement | null, done: () => void) {
  const goal = tray?.getBoundingClientRect();
  if (!goal || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
  const width = Math.min(window.innerWidth * 0.62, window.innerHeight * 0.5 * ratio, 520);
  const print = document.createElement('div');
  print.className = 'flying-print';
  print.style.width = `${width}px`;
  const image = new Image();
  image.src = url;
  image.alt = '';
  print.append(image);
  document.body.append(print);
  const x = goal.left + 34 - window.innerWidth / 2;
  const y = goal.top + goal.height / 2 - window.innerHeight * 0.44;
  const scale = 46 / width;
  print
    .animate(
      [
        { transform: 'translate(-50%, -50%) scale(.82) rotate(2deg)', opacity: 0, offset: 0 },
        { transform: 'translate(-50%, -50%) scale(1) rotate(-3deg)', opacity: 1, offset: 0.18, easing: 'ease-out' },
        { transform: 'translate(-50%, -50%) scale(1) rotate(-3deg)', opacity: 1, offset: 0.52, easing: 'cubic-bezier(.6,0,.3,1)' },
        { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${scale}) rotate(6deg)`, opacity: 1, offset: 1 },
      ],
      { duration: 1250, fill: 'forwards' }
    )
    .finished.catch(() => {})
    .then(() => {
      done();
      print.remove();
    });
}
