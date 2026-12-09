'use client';

import { useEffect, useRef } from 'react';
import { paintCardBack } from '@/lib/astra/card-back';
import { createJourneyPlayback, isJourneyTransition, nextJourneyStop, nextJourneySwipeStop, JUMP_OUT_START, JOURNEY_HEADER_START, RUNE_REWRITE_END, RUNE_REWRITE_START, STAR_TEXT_SETTLED, phase } from './journey-motion';
import { paintAssembly, paintRuneAtmosphere, paintRuneRewrite, prepareJourneyParticles } from './journey-particles';
import './astral-journey.css';

const constellation = [[-.34,.10],[-.21,-.16],[-.07,.04],[.06,-.26],[.23,-.11],[.29,.19],[.12,.26]];
const particles = Array.from({ length: 440 }, (_, index) => {
  const sample = (salt: number) => {
    const value = Math.sin((index + 1) * 78.233 + salt * 51.71) * 43758.5453;
    return value - Math.floor(value);
  };
  const angle = sample(1) * Math.PI * 2;
  const spread = .18 + sample(2) * .92;
  return { x: Math.cos(angle) * spread, y: Math.sin(angle) * spread, z: sample(3), scale: sample(4), tone: sample(5) };
});

function paintSpace(ctx: CanvasRenderingContext2D, width: number, height: number, progress: number, draw: number, time: number) {
  ctx.clearRect(0, 0, width, height);
  const centerX = width * .5;
  const centerY = height * .5;
  const unit = Math.min(width, height);
  const flight = phase(progress, 0, .16) * 1.15 - phase(progress, .9, 1) * .88;
  const speed = (1 - phase(progress, .01, .17)) * .8 + phase(progress, .9, .962) * (1 - phase(progress, .962, 1));
  const rotation = phase(progress, .31, .56) * .65 + phase(progress, .69, .855) * .95;
  const twist = Math.sin(rotation);
  const alignment = Math.cos(rotation);
  const collapse = 1 - .38 * Math.sin(phase(progress, .67, .865) * Math.PI);
  const count = width < 650 ? 140 : 230;
  for (let index = 0; index < count; index++) {
    const star = particles[index];
    const point = constellation[index];
    const depth = ((star.z - flight) % 1 + 1) % 1;
    const perspective = .27 / (.13 + depth);
    const gathered = point ? draw : 0;
    const driftX = (star.x * alignment - star.y * twist) * collapse;
    const driftY = (star.x * twist + star.y * alignment) * collapse;
    const x = centerX + unit * (driftX * perspective * (1 - gathered) + (point?.[0] ?? 0) * gathered);
    const y = centerY + unit * (driftY * perspective * (1 - gathered) + (point?.[1] ?? 0) * gathered);
    const radius = Math.min(2.2, (.28 + star.scale * 1.1) * perspective) + gathered;
    const fade = (phase(depth, 0, .12) * (1 - phase(depth, .8, 1))) * (.18 + .62 * star.scale);
    ctx.globalAlpha = Math.max(fade * (1 - draw * .56), gathered * .85);
    ctx.fillStyle = star.tone > .67 ? '#f9d7b6' : '#c8b4ff';
    if (speed > .1 && star.scale > .82 && !point) {
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = radius * .7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (centerX - x) * speed * .15, y + (centerY - y) * speed * .15);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const meteor = (time / 1000 + 1.5) % 8.8;
  if (progress < .34 && meteor < 1.3) {
    const tail = Math.min(115, width * .23);
    const x = width * .88 - meteor * width * .41;
    const y = height * .21 + meteor * height * .19;
    const trail = ctx.createLinearGradient(x, y, x + tail, y - tail * .46);
    trail.addColorStop(0, '#fff3d4');
    trail.addColorStop(1, '#bda2ff00');
    ctx.globalAlpha = Math.sin(meteor / 1.3 * Math.PI) * .68;
    ctx.strokeStyle = trail;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + tail, y - tail * .46);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

const chapters = [
  {
    label: 'Астрология', title: 'Что говорят звёзды',
    paragraphs: [
      'Натальная карта — снимок неба в момент вашего рождения. Она помогает увидеть, на что вы опираетесь, где чаще сомневаетесь и какие темы возвращаются в разные периоды жизни.',
      'На встрече мы разбираем ваш вопрос и смотрим, как он связан с текущим периодом. Вы уходите с пониманием, на что сейчас стоит обратить внимание и какие варианты у вас есть.',
    ],
  },
  {
    label: 'Таро', title: 'Какой путь выбрать',
    paragraphs: [
      'Расклад помогает разобрать ситуацию, в которой трудно принять решение. Мы смотрим, что происходит сейчас, чего вы можете не замечать и как меняется картина при разных вариантах действий.',
      'Карты дают повод проверить свои предположения и увидеть выбор с другой стороны. Разговор строится вокруг вашего вопроса и заканчивается конкретными шагами, которые можно обдумать после встречи.',
    ],
  },
  {
    label: 'Руны', title: 'Что сделать дальше',
    paragraphs: [
      'Рунический расклад подходит для точного вопроса, когда важно понять, что мешает сдвинуться с места и на что можно опереться прямо сейчас.',
      'Вместе мы разбираем, какие обстоятельства влияют на ситуацию, где у вас есть свобода решения и какой следующий шаг имеет смысл. В конце у вас остаётся ясная формулировка того, что можно сделать.',
    ],
  },
];

function ChapterCopy({ index }: { index: number }) {
  const { label, title, paragraphs } = chapters[index];
  return <div className="journey-copy"><span className="journey-label">{label}</span><h2>{title}</h2>{paragraphs.map(p => <p key={p}>{p}</p>)}</div>;
}

export default function AstralJourney({ cinematic, onFrame }: { cinematic: boolean; onFrame: (frame: number) => void }) {
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardSkyRef = useRef<HTMLCanvasElement>(null);
  const playbackRef = useRef<ReturnType<typeof createJourneyPlayback> | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const cardSky = cardSkyRef.current;
    if (!root || !stage || !canvas) return;
    stage.style.setProperty('--journey-card-back', `url("${paintCardBack().toDataURL()}")`);
    const context = canvas.getContext('2d');
    const skyContext = cardSky?.getContext('2d');
    const media = matchMedia('(prefers-reduced-motion: reduce), (max-height: 470px)');
    const playback = playbackRef.current ??= createJourneyPlayback();
    let width = 0;
    let height = 0;
    let measuredRatio = 0;
    let frame = 0;
    let last = -1;
    let lastPaint = 0;
    let cardSkyPainted = false;
    let openingSky: HTMLCanvasElement | undefined;
    let backdropPainted = false;
    let top = 0;
    let travel = 1;
    let layout: ReturnType<typeof prepareJourneyParticles> | undefined;
    let disposed = false;
    let gestureLocked = false;
    let lastWheel = -Infinity;
    let touchY: number | undefined;
    let touchLocked = false;
    let readUntil = 0;
    let lastPlayback = 0;
    let mobileProgress: number | undefined;
    let nativeTouchAt = -Infinity;
    let returnFromBooking = false;
    let mobileCommand: number | undefined;
    const coarsePointer = matchMedia('(pointer: coarse)');

    const render = (time: number) => {
      frame = 0;
      let currentScroll = scrollY;
      if (coarsePointer.matches && !media.matches && time - nativeTouchAt < 700) {
        const progress = (currentScroll - top) / travel;
        if (!returnFromBooking && mobileProgress !== undefined && mobileProgress >= 1 && progress < 1) {
          returnFromBooking = true;
          playback(1, time);
        }
        const stop = returnFromBooking ? .91
          : mobileCommand === undefined && mobileProgress !== undefined ? nextJourneyStop(mobileProgress, progress) : undefined;
        if (stop !== undefined) {
          mobileCommand = stop;
          const target = Math.round(top + stop * travel);
          if (currentScroll !== target) {
            scrollTo({ top: target, behavior: 'instant' });
            currentScroll = target;
          }
        }
      }
      mobileProgress = (currentScroll - top) / travel;
      if (mobileProgress < -.05 || mobileProgress > 1.04 || !coarsePointer.matches) mobileCommand = undefined;
      root.toggleAttribute('data-live', !media.matches && currentScroll >= top && currentScroll < top + travel * JOURNEY_HEADER_START);
      if (media.matches || currentScroll < top - height || currentScroll > top + travel + height) {
        return;
      }
      const progress = (currentScroll - top) / travel;
      const p = playback(mobileCommand ?? progress, time);
      const needsSyncPaint = [STAR_TEXT_SETTLED, RUNE_REWRITE_START, RUNE_REWRITE_END]
        .some(boundary => (p >= boundary) !== (lastPlayback >= boundary));
      if (p === 1 && lastPlayback > .905 && lastPlayback < 1 && progress >= 0 && progress < 1) {
        mobileCommand = undefined;
        document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (p !== lastPlayback && p > 0 && p < 1 && !isJourneyTransition(p)) {
        readUntil = time + 1500;
        gestureLocked = true;
      }
      lastPlayback = p;
      const active = progress >= 0 && progress < 1;
      if (active) frame = requestAnimationFrame(render);
      if (p === last && (!active || p >= .952 || time - lastPaint < 34)) return;
      const gathered = phase(p, .002, .151);
      const turn = phase(p, .402, .495);
      const approach = phase(p, .562, .604);
      const depth = phase(p, .307, .365) * (1 - approach);
      const angle = 180 * turn;
      const shell = phase(p, .334, .369);
      const slide = phase(p, .351, .405) * (1 - phase(p, .476, .525));
      const lift = phase(p, .389, .446) * (1 - phase(p, .475, .525));
      const plane = phase(p, .278, .307) * (1 - phase(p, .46, .52));
      const portraitRatio = Math.min(1, height * .58 / Math.max(1, width));
      const frontFull = approach * (1 - phase(p, .693, .781));
      const handoff = cinematic ? phase(p, JUMP_OUT_START, .955) : phase(p, .958, 1);
      if (p !== last) {
        last = p;
        if (active) onFrame(p);
        const values = {
          '--journey-nebula': cinematic ? phase(p, 0, .039) : 1,
          '--journey-space': (cinematic ? phase(p, 0, .019) : 1) * (1 - plane),
          '--journey-plane': plane,
          '--journey-nebula-shift': (phase(p, .3, .56) - phase(p, .67, .86) * 1.6) * 11 + 'deg',
          '--journey-draw': 1 - gathered,
          '--journey-star-copy': Number(p >= STAR_TEXT_SETTLED || (!layout && p >= .15)),
          '--journey-astro-mark': phase(p, .03, .15),
          '--journey-back-shell': shell,
          '--journey-front-shell': (1 - approach) * (1 - phase(p, .668, .71)),
          '--journey-show-back': angle < 90 ? 'visible' : 'hidden',
          '--journey-show-front': angle >= 90 ? 'visible' : 'hidden',
          '--journey-tarot-copy': Number(!layout || p < RUNE_REWRITE_START),
          '--journey-wallpaper': frontFull,
          '--journey-card-scale': 1 - depth * .42,
          '--journey-card-width': width * (1 - depth * (1 - portraitRatio)) + 'px',
          '--journey-card-angle': angle + 'deg',
          '--journey-card-slide': slide * Math.min(48, height * .062) + 'px',
          '--journey-card-lift': lift * Math.min(116, height * .14) + 'px',
          '--journey-card-pitch': lift * -19 + 'deg',
          '--journey-card-roll': slide * -6 + 'deg',
          '--journey-deck': phase(p, .341, .38) * (1 - approach),
          '--journey-scatter': phase(p, .316, .377) * (1 - approach),
          '--journey-scatter-scale': 1.33 - depth * .33,
          '--journey-card-light': Math.sin(turn * Math.PI) + .25 * depth,
          '--journey-rune-copy': Number(p >= RUNE_REWRITE_END || (!layout && p >= .84)) * (1 - phase(p, .923, .952)),
          '--journey-pull': 1 - phase(p, .922, .971) * .63,
          '--journey-world': 1 - handoff,
        };
        Object.entries(values).forEach(([name, value]) => stage.style.setProperty(name, String(value)));
        stage.dataset.beat = p < .307 ? 'stars' : p < .529 ? 'flip' : p < RUNE_REWRITE_START ? 'tarot' : p < RUNE_REWRITE_END ? 'letters' : p < .924 ? 'runes' : 'exit';
        stage.toggleAttribute('data-transitioning', isJourneyTransition(p));
      }
      const cardTransition = p >= .307 && p <= .609;
      if (!cardTransition) backdropPainted = false;
      if (context && width && height && (!cardTransition || !backdropPainted) && (needsSyncPaint || time - lastPaint >= 30)) {
        lastPaint = time;
        backdropPainted = cardTransition;
        if (p < STAR_TEXT_SETTLED && openingSky) {
          context.clearRect(0, 0, width, height);
          context.drawImage(openingSky, 0, 0, width, height);
        } else {
          paintSpace(context, width, height, p, gathered * (1 - phase(p, .29, .41)), time);
        }
        if (layout) {
          paintAssembly(context, width, height, layout, p, time);
          paintRuneAtmosphere(context, width, height, layout.runePaths, p, time);
          paintRuneRewrite(context, width, height, layout, p, time);
        }
      }
      if (skyContext && plane > 0 && !cardSkyPainted) {
        paintSpace(skyContext, width, height, .307, 0, time);
        cardSkyPainted = true;
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(render); };
    const trackNativeTouch = (event: TouchEvent) => {
      if (!coarsePointer.matches || media.matches || event.touches.length !== 1) return;
      const insideStage = event.target instanceof Node && stage.contains(event.target);
      if (event.type === 'touchstart') returnFromBooking = false;
      if (!insideStage && event.type === 'touchstart') mobileCommand = undefined;
      const scriptedHero = event.target instanceof Element && event.target.closest('.hero--cinematic .hero-stage');
      nativeTouchAt = insideStage || scriptedHero ? -Infinity : performance.now();
    };
    const onStageTouchStart = (event: TouchEvent) => {
      touchY = event.touches.length === 1 ? event.touches[0].clientY : undefined;
      touchLocked = false;
    };
    const onStageTouchMove = (event: TouchEvent) => {
      if (!coarsePointer.matches || media.matches || touchY === undefined || event.touches.length !== 1) return;
      const nextY = event.touches[0].clientY;
      const delta = touchY - nextY;
      if (touchLocked || isJourneyTransition(lastPlayback) || Math.abs(delta) < 28) return;
      const stop = nextJourneySwipeStop(lastPlayback, delta);
      if (stop === undefined) return;
      touchLocked = true;
      mobileCommand = stop >= 0 && stop < 1 ? stop : undefined;
      const navHeight = document.querySelector<HTMLElement>('.nav')?.offsetHeight ?? 0;
      const position = stop >= 1
        ? top + root.offsetHeight - navHeight
        : stop < 0 ? 0 : top + stop * travel;
      scrollTo({ top: position, behavior: 'smooth' });
      schedule();
    };
    const onStageWheel = (event: WheelEvent) => {
      if (media.matches || event.ctrlKey || event.shiftKey || !event.deltaY || !event.cancelable) return;
      const current = (scrollY - top) / travel;
      if (current < 0 || current >= 1) return;
      const now = performance.now();
      const continuing = now - lastWheel < 160;
      lastWheel = now;
      if (now < readUntil || (last >= 0 && isJourneyTransition(last)) || (gestureLocked && continuing)) {
        event.preventDefault();
        gestureLocked = true;
        return;
      }
      gestureLocked = false;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
      const stop = nextJourneyStop(current, current + event.deltaY * unit / travel);
      if (stop === undefined) return;
      event.preventDefault();
      gestureLocked = true;
      const offset = top + stop * travel;
      scrollTo({ top: event.deltaY > 0 ? Math.ceil(offset) : Math.floor(offset), behavior: 'instant' });
      schedule();
    };
    const measure = () => {
      if (disposed) return;
      const bounds = stage.getBoundingClientRect();
      const ratio = Math.min(devicePixelRatio || 1, 1, Math.sqrt(500_000 / Math.max(1, bounds.width * bounds.height)));
      width = bounds.width;
      height = bounds.height;
      top = root.getBoundingClientRect().top + scrollY;
      travel = Math.max(1, root.offsetHeight - height);
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (layout && measuredRatio === ratio && canvas.width === pixelWidth && canvas.height === pixelHeight) {
        schedule();
        return;
      }
      measuredRatio = ratio;
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      context?.setTransform(ratio, 0, 0, ratio, 0, 0);
      openingSky = document.createElement('canvas');
      openingSky.width = pixelWidth;
      openingSky.height = pixelHeight;
      const openingContext = openingSky.getContext('2d');
      if (openingContext) {
        openingContext.setTransform(ratio, 0, 0, ratio, 0, 0);
        paintSpace(openingContext, width, height, .025, 0, 0);
      }
      if (cardSky) {
        cardSkyPainted = false;
        cardSky.width = canvas.width;
        cardSky.height = canvas.height;
        skyContext?.setTransform(ratio, 0, 0, ratio, 0, 0);
      }
      if (context && width && height) layout = prepareJourneyParticles(stage, width, height);
      backdropPainted = false;
      last = -1;
      schedule();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    observer.observe(stage);
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('touchstart', trackNativeTouch, { passive: true });
    addEventListener('touchmove', trackNativeTouch, { passive: true });
    stage.addEventListener('wheel', onStageWheel, { passive: false });
    stage.addEventListener('touchstart', onStageTouchStart, { passive: true });
    stage.addEventListener('touchmove', onStageTouchMove, { passive: true });
    media.addEventListener('change', measure);
    void document.fonts.ready.then(() => {
      layout = undefined;
      measure();
    });
    measure();
    return () => {
      disposed = true;
      root.removeAttribute('data-live');
      removeEventListener('scroll', schedule);
      removeEventListener('touchstart', trackNativeTouch);
      removeEventListener('touchmove', trackNativeTouch);
      stage.removeEventListener('wheel', onStageWheel);
      stage.removeEventListener('touchstart', onStageTouchStart);
      stage.removeEventListener('touchmove', onStageTouchMove);
      media.removeEventListener('change', measure);
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [cinematic, onFrame]);

  return (
    <section className="astral-journey" id="journey" ref={rootRef} aria-label="Астрология, Таро и руны">
      <div className="journey-readable">{chapters.map(({ label }, index) => <ChapterCopy key={label} index={index} />)}</div>
      <div className="journey-stage" ref={stageRef} aria-hidden="true">
        <div className="journey-universe">
          <div className="journey-nebula" />
          <div className="journey-wallpaper" />
          <canvas ref={canvasRef} className="journey-space" />
          <div className="journey-scatter" />
          <div className="journey-deck" />
          <div className="journey-card">
            <div className="journey-face journey-back">
              <canvas ref={cardSkyRef} className="journey-card-sky" />
              <svg className="journey-astro-mark" viewBox="0 0 360 240" fill="none">
                <circle cx="180" cy="114" r="91" opacity=".27" />
                <circle cx="180" cy="114" r="76" strokeDasharray="1 7" opacity=".5" />
                <path d="M58 147 104 75 154 128 201 49 262 92 284 166 223 185" pathLength="1" className="journey-constellation" />
                {[[58,147],[104,75],[154,128],[201,49],[262,92],[284,166],[223,185]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="2" fill="currentColor" />)}
              </svg>
              <ChapterCopy index={0} />
            </div>
            <div className="journey-face journey-front">
              <ChapterCopy index={1} />
            </div>
            <div className="journey-edge" />
          </div>
          <div className="journey-rewritten"><ChapterCopy index={2} /></div>
          <div className="journey-measure">{chapters.map(({ label }, index) => <ChapterCopy key={label} index={index} />)}</div>
        </div>
      </div>
    </section>
  );
}
