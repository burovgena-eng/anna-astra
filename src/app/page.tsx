'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useMotionValue } from 'framer-motion';
import type { AstraWorld } from '@/lib/astra/world';
import SceneCanvas from '@/components/astra/SceneCanvas';
import { AtlasPlate, ScrollAtlas } from './scroll-atlas';
import AstralJourney from './astral-journey';
import { JUMP_OUT_START, phase } from './journey-motion';
import './astra.css';

const REDUCED = typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function smoothstep(a: number, b: number, v: number) {
  let t = (v - a) / (b - a);
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

const CARDS = [
  {
    title: 'Натальная карта',
    desc: 'Характер, циклы и периоды роста — от рождения до ближайших лет.',
    service: 'natal',
    icon: (
      <svg className="tc-ico" viewBox="0 0 40 40" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.2">
          <circle cx="20" cy="20" r="7" />
          <ellipse cx="20" cy="20" rx="16" ry="5.5" transform="rotate(-18 20 20)" />
        </g>
        <circle cx="20" cy="20" r="1.8" fill="currentColor" />
      </svg>
    ),
    includes: ['Сессия 60–90 минут', 'Запись и конспект с датами', 'Две недели поддержки'],
  },
  {
    title: 'Таро-расклад',
    desc: 'Ситуация сейчас: что происходит, что мешает, куда ведёт каждый вариант.',
    service: 'tarot',
    icon: (
      <svg className="tc-ico" viewBox="0 0 40 40" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
          <circle cx="20" cy="20" r="6.5" />
          <path d="M20 5v4M20 31v4M5 20h4M31 20h4M9.2 9.2l2.8 2.8M28 28l2.8 2.8M30.8 9.2L28 12M12 28l-2.8 2.8" />
        </g>
      </svg>
    ),
    includes: ['Расклад под ваш вопрос', 'Сессия 45–60 минут', 'Рекомендации по шагам'],
  },
  {
    title: 'Рунический запрос',
    desc: 'Короткий честный ориентир: сделать, подождать или выбрать другой путь.',
    service: 'runes',
    icon: (
      <svg className="tc-ico" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M24 5L14 14l11 7-10 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    includes: ['1–2 точных вопроса', 'Сессия 30–45 минут', 'Практические шаги'],
  },
  {
    title: 'Комплексная сессия',
    desc: 'Астрология задаёт контекст, таро и руны отвечают на острый запрос.',
    service: 'combo',
    icon: (
      <svg className="tc-ico" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M20 4C21 15 25 19 36 20 25 21 21 25 20 36 19 25 15 21 4 20 15 19 19 15 20 4Z" fill="none" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    ),
    includes: ['Сессия около 2 часов', 'Полный разбор и план', 'Приоритетная запись'],
  },
];

const SERVICES: Array<{ id: string; label: string }> = [
  { id: 'natal', label: 'Натальная карта' },
  { id: 'tarot', label: 'Таро' },
  { id: 'runes', label: 'Руны' },
  { id: 'combo', label: 'Комплексная' },
];

const CHAPTERS = [
  { id: 'journey', label: 'Атлас' },
  { id: 'booking', label: 'Запись' },
  { id: 'about', label: 'Подход' },
  { id: 'services', label: 'Сессии' },
  { id: 'faq', label: 'Вопросы' },
];

const FAQS = [
  {
    q: 'Нужно ли точное время рождения?',
    a: 'Для натальной карты — желательно с точностью до 15 минут. Если время неизвестно — работаем по солнечной карте или делаем ректификацию по ярким событиям жизни.',
  },
  {
    q: 'Это предсказание или психология?',
    a: 'Звёзды склоняют, а не обязывают. Я показываю варианты, вероятности и причины — решение всегда остаётся за вами.',
  },
  {
    q: 'Как проходит онлайн-сессия?',
    a: 'Видеозвонок 60–90 минут. Нужны только интернет и час тишины. После сессии — запись и конспект с ключевыми датами.',
  },
];

export default function Home() {
  /* ---------- refs ---------- */
  const worldRef = useRef<AstraWorld | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const readingRef = useRef<HTMLDivElement>(null);
  const serviceIndexRef = useRef<HTMLDivElement>(null);
  const atlasProgress = useMotionValue(0);
  const [chapter, setChapter] = useState(CHAPTERS[0].id);
  const heroRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const heroUIRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  const yearRef = useRef<HTMLSpanElement>(null);
  const preNumRef = useRef<HTMLDivElement>(null);

  /* ---------- state ---------- */
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(-1);
  const [service, setService] = useState('');
  const [consent, setConsent] = useState(false);
  const [invalid, setInvalid] = useState({ name: false, contact: false, service: false, consent: false });
  const [formError, setFormError] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [cinematic, setCinematic] = useState(false);
  const [preDone, setPreDone] = useState(false);
  const [preGone, setPreGone] = useState(false);
  const [debug, setDebug] = useState(false);
  const [debugLines, setDebugLines] = useState<string[]>([]);
  const [dateMin, setDateMin] = useState('');

  const finishedRef = useRef(false);
  const worldReadyRef = useRef(false);
  const minTimeRef = useRef(false);

  /* ---------- глобальные эффекты ---------- */
  useEffect(() => {
    document.documentElement.classList.add('js');
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    scrollTo(0, 0);
    if (yearRef.current) yearRef.current.textContent = String(new Date().getFullYear());
    setDateMin(new Date().toISOString().slice(0, 10));
    setDebug(new URLSearchParams(location.search).has('debug'));
  }, []);

  /* ---------- сцена + прелоадер ---------- */
  const finishPreloader = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setPreDone(true);
    document.body.classList.add('loaded');
    window.setTimeout(() => setPreGone(true), 700);
  };

  useEffect(() => {
    // минимальное время показа (или мгновенно при reduced motion)
    if (REDUCED) {
      minTimeRef.current = true;
      finishPreloader();
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 1100);
      if (preNumRef.current) preNumRef.current.textContent = String(Math.round(p * 100));
      if (p < 1) raf = requestAnimationFrame(tick);
      else {
        minTimeRef.current = true;
        if (worldReadyRef.current) finishPreloader();
      }
    };
    raf = requestAnimationFrame(tick);
    const guard = window.setTimeout(() => finishPreloader(), 6000);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(guard); };
  }, []);

  const onWorldReady = () => {
    worldReadyRef.current = true;
    if (!REDUCED) setCinematic(true);
    if (minTimeRef.current || REDUCED) finishPreloader();
  };

  const onJourneyFrame = useCallback((frame: number) => {
    if (!cinematic) return;
    worldRef.current?.setPaused(frame >= .041 && frame < JUMP_OUT_START - .009);
    worldRef.current?.setProgress(1 - phase(frame, JUMP_OUT_START, 1));
  }, [cinematic]);

  useEffect(() => {
    const stage = stageRef.current;
    const journey = document.getElementById('journey');
    const touchMode = matchMedia('(pointer: coarse) and (prefers-reduced-motion: no-preference) and (min-height: 471px)');
    if (!cinematic || !stage || !journey) return;
    let startY: number | undefined;
    let flightFrame = 0;
    const start = (event: TouchEvent) => {
      startY = !flightFrame && event.touches.length === 1 ? event.touches[0].clientY : undefined;
    };
    const move = (event: TouchEvent) => {
      if (!touchMode.matches || startY === undefined || event.touches.length !== 1) return;
      const currentY = event.touches[0].clientY;
      if (Math.abs(startY - currentY) < 30) return;
      const inward = currentY < startY;
      startY = undefined;
      const from = scrollY;
      const journeyBounds = journey.getBoundingClientRect();
      const to = inward ? from + journeyBounds.top + (journeyBounds.height - stage.offsetHeight) * .014 : 0;
      if (Math.abs(to - from) < 2) return;
      const started = performance.now();
      const fly = (now: number) => {
        const progress = phase(now - started, 0, 2200);
        scrollTo({ top: from + (to - from) * progress, behavior: 'instant' });
        flightFrame = progress < 1 ? requestAnimationFrame(fly) : 0;
      };
      flightFrame = requestAnimationFrame(fly);
    };
    stage.addEventListener('touchstart', start, { passive: true });
    stage.addEventListener('touchmove', move, { passive: true });
    return () => {
      stage.removeEventListener('touchstart', start);
      stage.removeEventListener('touchmove', move);
      cancelAnimationFrame(flightFrame);
    };
  }, [cinematic]);

  /* ---------- скролл-погружение ---------- */
  useEffect(() => {
    const journey = document.getElementById('journey');
    const journeyStage = journey?.querySelector<HTMLElement>('.journey-stage');
    const booking = document.getElementById('booking');
    const onScroll = () => {
      const y = scrollY;
      if (navRef.current) navRef.current.classList.toggle('scrolled', y > 40);
      const hero = heroRef.current;
      const stage = stageRef.current;
      if (!hero || !stage) return;
      const top = hero.getBoundingClientRect().top;
      const travel = hero.offsetHeight - stage.offsetHeight;
      const p = cinematic && travel > 0 ? Math.max(0, Math.min(1, -top / travel)) : 0;
      const journeyBounds = journey?.getBoundingClientRect();
      const stageHeight = journeyStage?.offsetHeight ?? 0;
      const journeyProgress = stageHeight && journeyBounds
        ? -journeyBounds.top / Math.max(1, journeyBounds.height - stageHeight)
        : 0;
      if (!cinematic || !stageHeight || journeyProgress < 0 || journeyProgress >= 1) {
        const pastBooking = journeyProgress >= 1 && (booking?.getBoundingClientRect().bottom ?? 1) <= 0;
        worldRef.current?.setPaused(pastBooking);
        worldRef.current?.setProgress(journeyProgress >= 1 ? 0 : p);
      }
      const fade = smoothstep(0, 0.19, p);
      if (heroUIRef.current) {
        heroUIRef.current.style.opacity = String(1 - fade);
        heroUIRef.current.style.transform = 'translateY(' + (-fade * 42) + 'px)';
        heroUIRef.current.inert = fade >= 1;
      }
      if (hintRef.current) hintRef.current.style.opacity = String(1 - smoothstep(0, 0.10, p));
      if (dimRef.current) {
        const contentFade = smoothstep(0.9, 1, p);
        const fallbackFade = smoothstep(0, 1, -top / stage.offsetHeight);
        dimRef.current.style.opacity = String((cinematic ? contentFade : fallbackFade) * (1 - phase(journeyProgress, -.1, .035)) * 0.67);
      }
    };
    addEventListener('scroll', onScroll, { passive: true });
    const observer = new ResizeObserver(onScroll);
    if (heroRef.current) observer.observe(heroRef.current);
    onScroll();
    return () => {
      removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [cinematic]);

  /* ---------- плавные якоря + закрытие меню ---------- */
  useEffect(() => {
    const handler = (e: Event) => {
      const a = (e.currentTarget as HTMLAnchorElement);
      const id = a.getAttribute('href');
      if (!id || id.length <= 1) return;
      const el = document.querySelector(id);
      if (el) {
        e.preventDefault();
        setMenuOpen(false);
        el.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
      }
    };
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'));
    links.forEach(a => a.addEventListener('click', handler));
    return () => links.forEach(a => a.removeEventListener('click', handler));
  }, []);

  useEffect(() => {
    document.body.classList.toggle('menu-open', menuOpen);
  }, [menuOpen]);

  /* ---------- reveal ---------- */
  useEffect(() => {
    if (!('IntersectionObserver' in window) || REDUCED) {
      document.querySelectorAll('[data-reveal]').forEach(el => el.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll('[data-reveal]').forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);

  /* ---------- курсор ---------- */
  useEffect(() => {
    const FINE = matchMedia('(pointer: fine)').matches;
    if (!FINE || REDUCED) return;
    const dot = document.querySelector<HTMLElement>('.cursor-dot');
    const ring = document.querySelector<HTMLElement>('.cursor-ring');
    const label = document.querySelector<HTMLElement>('.cursor-label');
    if (!dot || !ring) return;
    document.body.classList.add('has-cursor');
    let cx = -100, cy = -100, rx = -100, ry = -100;
    let raf = 0;
    const onMove = (e: MouseEvent) => {
      cx = e.clientX;
      cy = e.clientY;
      dot.style.transform = `translate(${cx}px,${cy}px)`;
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const onLeave = () => { dot.style.opacity = '0'; ring.style.opacity = '0'; };
    const onEnter = () => { dot.style.opacity = '1'; ring.style.opacity = '1'; };
    addEventListener('mousemove', onMove);
    document.addEventListener('mouseleave', onLeave);
    document.addEventListener('mouseenter', onEnter);
    const loop = () => {
      raf = 0;
      rx += (cx - rx) * 0.16; ry += (cy - ry) * 0.16;
      const moving = Math.abs(cx - rx) + Math.abs(cy - ry) > .3;
      if (!moving) { rx = cx; ry = cy; }
      ring.style.transform = `translate(${rx}px,${ry}px)`;
      if (moving) raf = requestAnimationFrame(loop);
    };
    const hosts = Array.from(document.querySelectorAll<HTMLElement>('a, button, .tcard, input, textarea, label'));
    const onH = (el: HTMLElement, enter: boolean) => () => {
      ring.classList.toggle('is-active', enter);
      const h = el.closest('[data-cursor]');
      if (label) label.textContent = enter && h ? h.getAttribute('data-cursor') || '' : '';
    };
    const unsubs: Array<() => void> = [];
    hosts.forEach(el => {
      const en = onH(el, true), le = onH(el, false);
      el.addEventListener('mouseenter', en);
      el.addEventListener('mouseleave', le);
      unsubs.push(() => { el.removeEventListener('mouseenter', en); el.removeEventListener('mouseleave', le); });
    });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
      document.removeEventListener('mouseenter', onEnter);
      document.body.classList.remove('has-cursor');
      unsubs.forEach(u => u());
    };
  }, []);

  /* ---------- магнитные кнопки ---------- */
  useEffect(() => {
    const FINE = matchMedia('(pointer: fine)').matches;
    if (!FINE || REDUCED) return;
    const mags = Array.from(document.querySelectorAll<HTMLElement>('.magnetic'));
    const subs: Array<() => void> = [];
    mags.forEach(el => {
      const mv = (e: MouseEvent) => {
        const r = el.getBoundingClientRect();
        el.style.transform = `translate(${(e.clientX - (r.left + r.width / 2)) * 0.22}px,${(e.clientY - (r.top + r.height / 2)) * 0.3}px)`;
      };
      const lv = () => { el.style.transform = 'translate(0,0)'; };
      el.addEventListener('mousemove', mv);
      el.addEventListener('mouseleave', lv);
      subs.push(() => { el.removeEventListener('mousemove', mv); el.removeEventListener('mouseleave', lv); });
    });
    return () => subs.forEach(u => u());
  }, []);

  useEffect(() => {
    const reading = readingRef.current;
    if (!reading) return;
    const sections = CHAPTERS.map(({ id }) => document.getElementById(id));
    const serviceIndex = serviceIndexRef.current;
    let frame = 0;
    const sync = () => {
      frame = 0;
      const readingBounds = reading.getBoundingClientRect();
      const navHeight = navRef.current?.offsetHeight;
      if (navHeight) reading.style.setProperty('--chapter-top', navHeight + 'px');
      const travel = Math.max(1, readingBounds.height - innerHeight);
      const progress = Math.max(0, Math.min(1, -readingBounds.top / travel));
      if (serviceIndex) {
        const bounds = serviceIndex.getBoundingClientRect();
        atlasProgress.set(Math.max(0, Math.min(1, (innerHeight / 2 - bounds.top) / Math.max(1, bounds.height))));
      }
      reading.style.setProperty('--reading-progress', String(progress));
      const reference = innerHeight * 0.39;
      let active = CHAPTERS[0].id;
      sections.forEach((section, index) => {
        if (section && section.getBoundingClientRect().top <= reference) active = CHAPTERS[index].id;
      });
      setChapter(active);
    };
    const requestSync = () => { if (!frame) frame = requestAnimationFrame(sync); };
    const resize = new ResizeObserver(requestSync);
    resize.observe(reading);
    if (navRef.current) resize.observe(navRef.current);
    addEventListener('scroll', requestSync, { passive: true });
    addEventListener('resize', requestSync);
    requestSync();
    return () => {
      removeEventListener('scroll', requestSync);
      removeEventListener('resize', requestSync);
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [atlasProgress]);

  /* ---------- FAQ ---------- */
  const faqRefs = useRef<Array<HTMLDivElement | null>>([]);
  useEffect(() => {
    const el = faqRefs.current[openFaq];
    if (el) el.style.maxHeight = el.scrollHeight + 'px';
    return () => { if (el) el.style.maxHeight = ''; };
  }, [openFaq]);
  useEffect(() => {
    const onResize = () => {
      const el = faqRefs.current[openFaq];
      if (el) el.style.maxHeight = el.scrollHeight + 'px';
    };
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, [openFaq]);

  /* ---------- отладочная панель ---------- */
  useEffect(() => {
    if (!debug) return;
    const iv = window.setInterval(() => {
      const w = window as unknown as { __astraStatus?: string[]; __fps?: number };
      const fps = w.__fps ? ` · ${w.__fps} fps` : '';
      setDebugLines([`◈ Anna Astra · диагностика${fps}`, ...(w.__astraStatus ?? [])]);
    }, 400);
    return () => window.clearInterval(iv);
  }, [debug]);

  /* ---------- форма ---------- */
  const submitBooking = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const contact = String(fd.get('contact') || '').trim();
    const date = String(fd.get('date') || '');
    const question = String(fd.get('question') || '').trim();
    const bad = { name: !name, contact: contact.length <= 2, service: !service, consent: !consent };
    setInvalid(bad);
    setEmailDraft('');
    if (bad.name || bad.contact || bad.service || bad.consent) {
      setFormError('Заполните выделенные поля.');
      return;
    }
    setFormError('');
    if (process.env.NEXT_PUBLIC_STATIC_EXPORT === '1') {
      const label = SERVICES.find(item => item.id === service)?.label || service;
      const subject = encodeURIComponent('Запись на консультацию — ' + label);
      const body = encodeURIComponent(
        `Имя: ${name}\nКонтакт: ${contact}\nУслуга: ${label}\nДата: ${date || '—'}\nВопрос: ${question || '—'}`,
      );
      setEmailDraft(`mailto:hello@anna-astra.com?subject=${subject}&body=${body}`);
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, contact, service, date: date || null, question: question || null, consent }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || result?.ok !== true) {
        setFormError(result?.error || 'Заявку не удалось отправить. Попробуйте ещё раз.');
        return;
      }
      form.reset();
      setService('');
      setConsent(false);
      setShowSuccess(true);
    } catch {
      setFormError('Связь с сервером прервалась. Попробуйте ещё раз.');
    } finally {
      setSending(false);
    }
  };

  /* ---------- разметка ---------- */
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      <SceneCanvas worldRef={worldRef} onReady={onWorldReady} />

      <div className="page-dim" ref={dimRef} aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />
      <div className="cursor-dot" aria-hidden="true" />
      <div className="cursor-ring" aria-hidden="true"><span className="ring-in" /><span className="cursor-label" /></div>

      {!preGone && (
        <div id="preloader" className={preDone ? 'done' : ''} role="status" aria-live="polite">
          <div className="pre-inner">
            <svg className="pre-wheel" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(216,183,118,.5)" strokeWidth="1" strokeDasharray="3 6" />
              <circle cx="50" cy="50" r="34" fill="none" stroke="rgba(216,183,118,.8)" strokeWidth="1" />
              <path d="M50 24C51.5 38 62 48.5 76 50 62 51.5 51.5 62 50 76 48.5 62 38 51.5 24 50 38 48.5 48.5 38 50 24Z" fill="none" stroke="#F2DCA8" strokeWidth="1.2" />
            </svg>
            <div className="pre-num" ref={preNumRef}>0</div>
            <div className="pre-word">Anna&nbsp;Astra</div>
          </div>
        </div>
      )}

      <header className="nav" ref={navRef}>
        <div className="container nav-inner">
          <a href="#hero" className="logo" aria-label="Anna Astra — наверх">
            <svg className="logo-mark" viewBox="0 0 32 32" aria-hidden="true">
              <circle cx="16" cy="16" r="14" fill="none" stroke="rgba(216,183,118,.55)" strokeWidth="1" />
              <circle cx="16" cy="16" r="9.5" fill="none" stroke="rgba(216,183,118,.3)" strokeWidth="1" strokeDasharray="2 4" />
              <path d="M16 7C16.9 12.8 19.2 15.1 25 16 19.2 16.9 16.9 19.2 16 25 15.1 19.2 12.8 16.9 7 16 12.8 15.1 15.1 12.8 16 7Z" fill="#E9CF9C" />
            </svg>
            <span className="logo-text">Anna&nbsp;<b>Astra</b></span>
          </a>
          <nav className="nav-links" aria-label="Основная навигация">
            <a href="#about">Обо мне</a>
            <a href="#services">Направления</a>
            <a href="#faq">Вопросы</a>
          </nav>
          <a href="#booking" className="btn btn-primary btn-sm nav-cta magnetic" data-cursor="Записаться"><span className="btn-label">Записаться</span></a>
          <button className="burger" type="button" aria-label="Меню" aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}>
            <span /><span />
          </button>
        </div>
      </header>

      <div className="mobile-menu" aria-hidden={!menuOpen}>
        <nav aria-label="Мобильная навигация">
          <a href="#about">Обо мне</a>
          <a href="#services">Направления</a>
          <a href="#faq">Вопросы</a>
          <a href="#booking" className="mm-cta">Записаться на сеанс ✶</a>
        </nav>
      </div>

      <main>
        <section id="hero" ref={heroRef} className={cinematic ? "hero hero--cinematic" : "hero"}>
          <div className="hero-stage" ref={stageRef}>
            <div className="hero-ui container" ref={heroUIRef}>
              <p className="overline" data-hero>Anna Astra · астрология · таро · руны</p>
              <h1 className="hero-title" data-hero>Загляните внутрь — <em>ответ уже там</em></h1>
              <p className="hero-sub" data-hero>Астрология, таро и руны — язык, на котором небо отвечает на ваши вопросы. Я помогаю его расслышать.</p>
              <div className="hero-cta" data-hero>
                <a href="#booking" className="btn btn-primary magnetic" data-cursor="Записаться"><span className="btn-label">Записаться на сеанс</span><span className="btn-star">✶</span></a>
              </div>
            </div>
            <div className="scroll-hint" ref={hintRef} aria-hidden="true">
              <span className="hint-star">✶</span><span className="hint-line" /><span className="hint-text">Листайте, чтобы войти в шар</span>
            </div>
          </div>
        </section>

        <div className="reading" ref={readingRef}>
          <AstralJourney cinematic={cinematic} onFrame={onJourneyFrame} />
          <div className="chapter-bar">
            <nav className="container chapter-links" aria-label="Разделы сайта">
              {CHAPTERS.map(item => (
                <a key={item.id} href={'#' + item.id}
                  aria-current={chapter === item.id ? 'location' : undefined}>{item.label}</a>
              ))}
            </nav>
            <div className="chapter-progress" aria-hidden="true" />
          </div>

        <section id="booking" className="sec">
          <div className="container booking-grid">
            <div className="b-info">
              <p className="overline" data-reveal>Запись открыта</p>
              <h2 className="sec-title" data-reveal>Расскажите о запросе — <em>остальное сделаю я</em></h2>
              <ul className="b-list">
                <li data-reveal><span>✶</span>Онлайн — из любой точки мира</li>
                <li data-reveal><span>✶</span>Лично — по договорённости</li>
                <li data-reveal><span>✶</span>Ответ — в течение суток</li>
              </ul>
              <div className="contact-rows">
                <a className="contact-chip" href="https://t.me/anna_astra" target="_blank" rel="noopener" data-reveal>
                  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"><path d="M21 4L3 11.5l6 2.2L11 20l3.2-4.6L21 4Z" /><path d="M9 13.7L21 4" strokeLinecap="round" /></svg>
                  <span>Telegram · @anna_astra</span><em>быстрее всего</em>
                </a>
                <a className="contact-chip" href="mailto:hello@anna-astra.com" data-reveal>
                  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 7 8.5 6 8.5-6" strokeLinecap="round" /></svg>
                  <span>hello@anna-astra.com</span><em>для подробных запросов</em>
                </a>
              </div>
            </div>
            <form className="form-card pc-corners" noValidate data-reveal onSubmit={submitBooking}
              onChange={() => { if (emailDraft) setEmailDraft(''); }}>
              <fieldset className="field">
                <legend>Направление</legend>
                <div className={'service-radios' + (invalid.service ? ' invalid' : '')}>
                  {SERVICES.map(s => (
                    <span className={'sr-item' + (service === s.id ? ' checked' : '')} key={s.id}>
                      <input type="radio" id={'s-' + s.id} name="service" value={s.id}
                        checked={service === s.id}
                        onChange={() => { setService(s.id); setInvalid(v => ({ ...v, service: false })); }} />
                      <label htmlFor={'s-' + s.id}>{s.label}</label>
                    </span>
                  ))}
                </div>
              </fieldset>
              <div className="f-row">
                <div className={'field' + (invalid.name ? ' invalid' : '')}>
                  <label htmlFor="f-name">Ваше имя</label>
                  <input id="f-name" name="name" type="text" autoComplete="name" maxLength={120} placeholder="Как к вам обращаться"
                    onChange={() => setInvalid(v => ({ ...v, name: false }))} />
                </div>
                <div className={'field' + (invalid.contact ? ' invalid' : '')}>
                  <label htmlFor="f-contact">Связь с вами</label>
                  <input id="f-contact" name="contact" type="text" maxLength={200} placeholder="Telegram / телефон / e-mail"
                    onChange={() => setInvalid(v => ({ ...v, contact: false }))} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="f-date">Желаемая дата <em>— необязательно</em></label>
                <input id="f-date" name="date" type="date" min={dateMin || undefined} />
              </div>
              <div className="field">
                <label htmlFor="f-question">Ваш запрос</label>
                <textarea id="f-question" name="question" rows={3} maxLength={2000} placeholder="Коротко: ситуация и вопрос" />
              </div>
              <label className={'consent' + (invalid.consent ? ' invalid' : '')}>
                <input type="checkbox" checked={consent}
                  onChange={e => { setConsent(e.target.checked); setInvalid(v => ({ ...v, consent: false })); }} />
                <span className="c-box" aria-hidden="true" />
                <span className="c-text">Согласен(на) на обработку данных для связи по заявке</span>
              </label>
              <p className="form-error" role="alert">{formError}</p>
              {emailDraft && <a className="booking-draft" href={emailDraft}>Открыть черновик письма</a>}
              <button type="submit" className={'btn btn-primary submit magnetic' + (sending ? ' is-loading' : '')} disabled={sending}>
                <span className="btn-label">{process.env.NEXT_PUBLIC_STATIC_EXPORT === '1' ? 'Подготовить письмо' : 'Отправить заявку'}</span><span className="btn-star">✶</span>
              </button>
            </form>
          </div>
        </section>

        <section id="about" className="sec">
          <div className="container about-grid">
            <div className="portrait-wrap" data-reveal>
              <div className="portrait-card pc-corners">
                <span className="pc-badge">✶ практикующий астролог</span>
                <svg className="emblem" viewBox="0 0 420 440" aria-hidden="true">
                  <defs>
                    <radialGradient id="eg" cx="50%" cy="49%" r="60%">
                      <stop offset="0%" stopColor="rgba(242,220,168,.14)" />
                      <stop offset="100%" stopColor="rgba(242,220,168,0)" />
                    </radialGradient>
                  </defs>
                  <circle cx="210" cy="215" r="192" fill="url(#eg)" />
                  <circle cx="210" cy="215" r="192" fill="none" stroke="rgba(226,196,140,.45)" strokeWidth="1" />
                  <circle cx="210" cy="215" r="182" fill="none" stroke="rgba(226,196,140,.55)" strokeWidth="10" strokeDasharray="1.5 46.1" />
                  <circle cx="210" cy="215" r="170" fill="none" stroke="rgba(226,196,140,.18)" strokeDasharray="1 7" />
                  <g className="em-orbit">
                    <circle cx="210" cy="215" r="146" fill="none" stroke="rgba(140,123,224,.4)" strokeDasharray="2 9" />
                    <circle cx="356" cy="215" r="4.5" fill="#B7A8F2" />
                    <circle cx="64" cy="215" r="2.6" fill="rgba(242,220,168,.85)" />
                  </g>
                  <path className="em-spark" d="M210 150C214.5 196 229 210.5 275 215 229 219.5 214.5 234 210 280 205.5 234 191 219.5 145 215 191 210.5 205.5 196 210 150Z" fill="#F2DCA8" />
                </svg>
                <div className="pc-caption">
                  <span className="pc-name">Анна</span>
                  <span className="pc-role">астролог · таролог · рунический практик</span>
                </div>
              </div>
            </div>
            <div className="about-copy">
              <h2 className="sec-title" data-reveal>Я Анна. <em>Помогаю увидеть варианты.</em></h2>
              <p data-reveal>Астрология даёт карту характера и ритмов, таро — точный снимок ситуации, руны — прямой инструмент для конкретного вопроса. Я соединяю их с психологическим подходом: не «судьба решает», а ясные варианты и сроки — решение остаётся за вами.</p>
              <blockquote className="about-quote" data-reveal>
                <p>«Astra inclinant, non necessitant» — звёзды склоняют, но не обязывают.</p>
                <cite>приписывается Птолемею</cite>
              </blockquote>
            </div>
          </div>
        </section>

        <section id="services" className="sec service-section">
          <div className="container service-layout">
            <header className="service-intro">
              <h2 className="sec-title">Четыре способа <em>разобрать вопрос.</em></h2>
              <p>Выберите формат по тому, что хотите понять, и посмотрите, что входит в сессию.</p>
              <ScrollAtlas progress={atlasProgress} />
            </header>
            <div className="service-index" ref={serviceIndexRef}>
              {CARDS.map((card, index) => (
                <article className="service-entry" key={card.service}>
                  {card.icon}
                  <div className="service-copy">
                    <h3>{card.title}</h3>
                    <div className="atlas-inline"><AtlasPlate index={index} /></div>
                    <p>{card.desc}</p>
                    <ul>{card.includes.map(detail => <li key={detail}>{detail}</li>)}</ul>
                    <a href="#booking" className="service-link" onClick={() => setService(card.service)}>Выбрать сессию <span aria-hidden="true">↗</span></a>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="faq" className="sec">
          <div className="container faq-wrap">
            <div className="sec-head center">
              <div>
                <p className="overline" data-reveal>Вопросы</p>
                <h2 className="sec-title" data-reveal>Коротко <em>о главном</em></h2>
              </div>
            </div>
            <div className="faq-list">
              {FAQS.map((f, i) => (
                <div data-reveal="true" key={i}>
                  <div className={'faq-item' + (openFaq === i ? ' open' : '')}>
                    <button className="faq-q" type="button" aria-expanded={openFaq === i}
                      onClick={() => setOpenFaq(v => (v === i ? -1 : i))}>
                      <span>{f.q}</span><span className="faq-ico" aria-hidden="true" />
                    </button>
                    <div className="faq-a" ref={el => { faqRefs.current[i] = el; }}>
                      <div className="faq-a-in"><p>{f.a}</p></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
        </div>
      </main>

      <footer className="footer" style={{ marginTop: 'auto' }}>
        <div className="container">
          <div className="foot-top">
            <span className="foot-mark">Anna&nbsp;Astra&nbsp;✶</span>
            <nav className="foot-nav" aria-label="Навигация в подвале">
              <a href="#about">Обо мне</a>
              <a href="#services">Направления</a>
              <a href="#faq">Вопросы</a>
              <a href="#booking">Записаться</a>
            </nav>
          </div>
          <div className="foot-bottom">
            <span>© <span ref={yearRef}>2026</span> Anna Astra · астрология · таро · руны</span>
            <span className="foot-note">
              Консультации не заменяют медицинскую, клиническую психологическую, юридическую и финансовую помощь.<br />
              3D-движок: <a href="https://github.com/blendi-remade/dioramas" target="_blank" rel="noopener" style={{ color: 'inherit' }}>Dioramas</a> · MIT · текстуры: <a href="https://polyhaven.com" target="_blank" rel="noopener" style={{ color: 'inherit' }}>Poly Haven</a> · CC0
            </span>
          </div>
        </div>
      </footer>

      <div id="successOverlay" className={showSuccess ? 'show' : ''} role="dialog" aria-modal="true" aria-label="Заявка отправлена">
        <div className="succ-panel pc-corners">
          <span className="succ-star" aria-hidden="true">✶</span>
          <h3 className="succ-title">Заявка отправлена</h3>
          <p className="succ-text">Спасибо за доверие — я свяжусь с вами в течение суток.</p>
          <button className="btn btn-ghost succ-close" type="button" onClick={() => setShowSuccess(false)}><span className="btn-label">Хорошо</span></button>
        </div>
      </div>

      {debug && (
        <div id="astra-debug">
          {debugLines.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      )}
    </div>
  );
}
