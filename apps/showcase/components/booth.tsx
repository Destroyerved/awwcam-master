'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FilmCanvas, type FilmSource } from '@/lib/film/film-canvas';
import { lookById, lookTitle } from '@/lib/film/looks';
import { dateStamp, stampDate } from '@/lib/segments';

const MOODS = [
  { id: 'night', name: 'Night out', looks: ['ccd-02', 'film-10', 'film-08', 'film-12'] },
  { id: 'soft', name: 'Soft', looks: ['film-09', 'film-07', 'film-15', 'film-16'] },
  { id: '2005', name: '2005', looks: ['ccd-01', 'ccd-03', 'ccd-06', 'ccd-05'] },
  { id: 'drama', name: 'Drama', looks: ['film-13', 'film-14', 'film-17', 'film-18'] },
];
const PAPERS = [
  { id: 'pink', name: 'Pink', color: '#ffc2d8', ink: '#2b0716' },
  { id: 'butter', name: 'Butter', color: '#ffe07a', ink: '#2b0716' },
  { id: 'ice', name: 'Ice', color: '#a9e5ff', ink: '#2b0716' },
  { id: 'plum', name: 'Plum', color: '#2b0716', ink: '#ffd3e3' },
];
const STRIP = { width: 600, height: 1800, edge: 36, top: 40, gap: 20, frame: [528, 396] };

type Framing = { zoom?: number; shift?: [number, number] };
type Source = { kind: 'camera' | 'photos' | 'scenes'; frames: { source: FilmSource; framing: Framing }[]; stream?: MediaStream };
type State = 'closed' | 'waiting' | 'open' | 'shooting' | 'done';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });

/** Other parts of the same picture, so a strip from one photo still has four different frames. */
const VARIATIONS: Framing[] = [{}, { zoom: 1.7, shift: [0.4, 0.2] }, { zoom: 1.35, shift: [-0.5, -0.1] }, { zoom: 2.1, shift: [0, 0.1] }];

export function Booth() {
  const screen = useRef<HTMLCanvasElement>(null);
  const film = useRef<FilmCanvas>(null);
  const source = useRef<Source>(null);
  const picker = useRef<HTMLInputElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const run = useRef(0);
  const [state, setState] = useState<State>('closed');
  const [mood, setMood] = useState(MOODS[0]);
  const [paper, setPaper] = useState(PAPERS[0]);
  const [shot, setShot] = useState(0);
  const [count, setCount] = useState(0);
  const [flash, setFlash] = useState(0);
  const [strip, setStrip] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const frames = useRef<HTMLCanvasElement[]>([]);

  const stop = useCallback(() => {
    source.current?.stream?.getTracks().forEach((track) => track.stop());
    source.current = null;
  }, []);

  useEffect(
    () => () => {
      run.current++;
      stop();
      film.current?.dispose();
      film.current = null;
    },
    [stop]
  );

  const draw = useCallback((index: number, looks: string[], seed = 1 + Math.random() * 40) => {
    const now = source.current;
    if (!now || !film.current) return false;
    const { source: picture, framing } = now.frames[index % now.frames.length];
    return film.current.draw(picture, lookById(looks[index % looks.length]), { ...framing, mirror: now.kind === 'camera', seed });
  }, []);

  // The picture on the booth's screen
  useEffect(() => {
    if (state !== 'open' && state !== 'shooting') return;
    let frame = 0;
    let last = 0;
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      // Grain that changes on every frame of a fast screen looks like noise, not like film
      if (time - last < (source.current?.kind === 'camera' ? 32 : 70)) return;
      last = time;
      draw(shot, mood.looks);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state, shot, mood, draw]);

  async function open(kind: Source['kind'], files?: FileList | null) {
    setProblem('');
    setState('waiting');
    try {
      film.current ??= new FilmCanvas(screen.current!);
      let next: Source;
      if (kind === 'camera') {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
        const video = document.createElement('video');
        video.playsInline = true;
        video.muted = true;
        video.srcObject = stream;
        await video.play();
        next = { kind, stream, frames: [{ source: video, framing: {} }] };
      } else if (kind === 'photos') {
        const pictures = await Promise.all([...(files ?? [])].filter((file) => file.type.startsWith('image/')).slice(0, 4).map((file) => createImageBitmap(file, { resizeWidth: 1600 })));
        if (!pictures.length) throw new Error('none');
        next = { kind, frames: Array.from({ length: 4 }, (_, i) => ({ source: pictures[i % pictures.length], framing: VARIATIONS[Math.floor(i / pictures.length)] })) };
      } else {
        const [table, street] = await Promise.all([loadImage('/scenes/table.webp'), loadImage('/scenes/street.webp')]);
        next = {
          kind,
          frames: [
            { source: table, framing: { zoom: 1.05 } },
            { source: street, framing: { zoom: 1.2 } },
            { source: table, framing: { zoom: 2, shift: [0.75, 0.35] } },
            { source: street, framing: { zoom: 2.1, shift: [-0.35, -0.2] } },
          ],
        };
      }
      stop();
      source.current = next;
      setShot(0);
      setStrip(null);
      setState('open');
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      setState('closed');
      setProblem(
        !film.current
          ? "The photobooth needs WebGL, and that's off or missing in this browser."
          : kind === 'photos'
          ? "That picture couldn't be opened. JPEG, PNG and WebP work."
          : name === 'NotAllowedError'
            ? 'Your browser said no to the camera. Allow it at the address bar, or use photos you already have.'
            : kind === 'camera'
              ? 'No camera was found. You can use photos you already have.'
              : "The pictures didn't load. Try it again."
      );
    }
  }

  const print = useCallback((pictures: HTMLCanvasElement[], { color, ink }: (typeof PAPERS)[number]) => {
    const canvas = document.createElement('canvas');
    canvas.width = STRIP.width;
    canvas.height = STRIP.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const [w, h] = STRIP.frame;
    pictures.forEach((picture, index) => ctx.drawImage(picture, STRIP.edge, STRIP.top + index * (h + STRIP.gap), w, h));
    ctx.fillStyle = ink;
    ctx.font = `800 42px ${getComputedStyle(document.documentElement).getPropertyValue('--font-display')}`;
    ctx.fillText('awwcam', STRIP.edge, 1762);
    ctx.font = `600 24px ${getComputedStyle(document.documentElement).getPropertyValue('--font-display')}`;
    ctx.textAlign = 'right';
    ctx.fillText(dateStamp(), STRIP.width - STRIP.edge, 1760);
    return canvas.toDataURL('image/jpeg', 0.92);
  }, []);

  async function start() {
    const me = ++run.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const live = source.current?.kind === 'camera';
    frames.current = [];
    setStrip(null);
    setState('shooting');
    for (let index = 0; index < 4; index++) {
      setShot(index);
      for (let number = live ? 3 : index ? 1 : 3; number > 0; number--) {
        setCount(number);
        await pause(live ? 750 : 520);
        if (run.current !== me) return;
      }
      setCount(0);
      draw(index, mood.looks);
      const frame = document.createElement('canvas');
      frame.width = screen.current!.width;
      frame.height = screen.current!.height;
      const ctx = frame.getContext('2d')!;
      ctx.drawImage(screen.current!, 0, 0);
      stampDate(ctx, frame.width - 40, frame.height - 36, 34);
      frames.current.push(frame);
      if (!still) setFlash((n) => n + 1);
      await pause(650);
      if (run.current !== me) return;
    }
    setStrip(print(frames.current, paper));
    setState('done');
    // On a phone the strip comes out below the edge of the screen
    await pause(60);
    if (foot.current!.getBoundingClientRect().bottom > window.innerHeight + 40) foot.current!.scrollIntoView({ block: 'end' });
  }

  const pickPaper = (next: (typeof PAPERS)[number]) => {
    setPaper(next);
    if (state === 'done') setStrip(print(frames.current, next));
  };

  const leave = () => {
    run.current++;
    stop();
    setState('closed');
    setCount(0);
  };

  const isOpen = state === 'open' || state === 'shooting' || state === 'done';

  return (
    <section id="booth" className="booth" data-mark="booth">
      <div className="booth-head">
        <h2>Step into the photobooth</h2>
        <p>Four pictures, four looks, one strip to keep. Your pictures never leave this tab.</p>
      </div>

      <div className="cabinet" data-state={state}>
        <div className="sign" aria-hidden="true"><span>Photobooth</span></div>
        <div className="window">
          <canvas ref={screen} width={1056} height={792} aria-label="The booth's screen" role="img" />
          {state === 'shooting' && <p className="shot-name">{lookTitle(lookById(mood.looks[shot]))}</p>}
          <p className="count" aria-live="assertive" key={`${shot}-${count}`}>{count || ''}</p>
          {flash > 0 && <span className="flash" key={flash} />}
          <div className="curtain" data-open={isOpen || undefined} aria-hidden="true"><i /><i /></div>
          {!isOpen && (
            <div className="step-in">
              <button type="button" className="btn btn-white" disabled={state === 'waiting'} onClick={() => open('camera')}>
                {state === 'waiting' ? 'Opening…' : 'Use my camera'}
              </button>
              <button type="button" className="btn btn-plum" disabled={state === 'waiting'} onClick={() => picker.current?.click()}>Use my photos</button>
              <button type="button" className="quiet" disabled={state === 'waiting'} onClick={() => open('scenes')}>Try it with our pictures</button>
              <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(event) => { const { files } = event.target; if (files?.length) void open('photos', files); event.target.value = ''; }} />
            </div>
          )}
        </div>

        <div className="panel" inert={!isOpen || state === 'shooting'}>
          <fieldset className="chips">
            <legend>Mood</legend>
            {MOODS.map((one) => (
              <label key={one.id}>
                <input type="radio" name="mood" checked={mood === one} onChange={() => { setMood(one); setShot(0); if (state === 'done') setState('open'); }} />
                <span>{one.name}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="swatches">
            <legend>Paper</legend>
            {PAPERS.map((one) => (
              <label key={one.id}>
                <input type="radio" name="paper" checked={paper === one} onChange={() => pickPaper(one)} aria-label={one.name} />
                <span style={{ background: one.color }} />
              </label>
            ))}
          </fieldset>
          <button type="button" className="go" onClick={start}>{state === 'done' ? 'Again' : 'Start'}</button>
        </div>
        <div className="slot">
          <div className="chute">{strip && <img src={strip} width="600" height="1800" alt="Your strip with four pictures" />}</div>
        </div>
      </div>

      <div className="booth-foot" role="status" ref={foot}>
        {problem && <p className="problem">{problem}</p>}
        {state === 'done' && strip && <a className="btn btn-white" href={strip} download="awwcam-strip.jpg">Save the strip</a>}
        {isOpen && state !== 'shooting' && <button type="button" className="quiet" onClick={leave}>Close the curtain</button>}
      </div>
    </section>
  );
}
