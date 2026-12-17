import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * Motion for the marketing pages only (never /app). Browser-only: this file is imported
 * after hydration, so prerendered HTML is plain and complete without it. Everything here is
 * skipped under prefers-reduced-motion, and content is never hidden until JS has marked
 * the page `motion-on`.
 */

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function startLenis(): Lenis {
  const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  // In-page links and #hashes go through Lenis so they glide too.
  document.addEventListener('click', (event) => {
    const a = (event.target as Element | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
    const id = a?.getAttribute('href')?.slice(1);
    const target = id ? document.getElementById(id) : null;
    if (target) {
      event.preventDefault();
      lenis.scrollTo(target, { offset: -80 });
      history.pushState(null, '', `#${id}`);
    }
  });
  return lenis;
}

function progressBar(): void {
  const bar = document.createElement('div');
  bar.className = 'scroll-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);
  gsap.to(bar, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.2 } });
}

function heroEntrance(): void {
  const lines = gsap.utils.toArray<HTMLElement>('[data-hero-line]');
  const rest = gsap.utils.toArray<HTMLElement>('[data-hero-in]');
  if (lines.length === 0 && rest.length === 0) return;
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  if (lines.length > 0) tl.from(lines, { yPercent: 110, duration: 0.9, stagger: 0.12 });
  if (rest.length > 0) tl.from(rest, { autoAlpha: 0, y: 18, duration: 0.7, stagger: 0.08 }, lines.length > 0 ? '-=0.5' : 0);
}

function reveals(): void {
  gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
    gsap.from(el, {
      autoAlpha: 0,
      y: 28,
      duration: 0.8,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  });
  // Groups: children appear one after another.
  gsap.utils.toArray<HTMLElement>('[data-reveal-group]').forEach((group) => {
    gsap.from(Array.from(group.children), {
      autoAlpha: 0,
      y: 32,
      duration: 0.7,
      ease: 'power3.out',
      stagger: 0.1,
      scrollTrigger: { trigger: group, start: 'top 82%', once: true },
    });
  });
}

/** Text-heavy pages: blocks arrive as you reach them, in small batches so a long page keeps its rhythm. */
function proseReveals(): void {
  const targets = '.prose > h2, .prose > h3, .prose > p, .prose > ul, .prose > ol, .prose > .callout, .prose > pre, .prose > table, .feature-group__head, .feature-list li, .principles > div, .plain-list li';
  const items = gsap.utils.toArray<HTMLElement>(targets).filter((el) => !el.closest('[data-reveal-group]'));
  if (items.length > 0) ScrollTrigger.batch(items, {
    start: 'top 88%',
    once: true,
    onEnter: (batch) => gsap.from(batch, { autoAlpha: 0, y: 22, duration: 0.65, ease: 'power3.out', stagger: 0.08, overwrite: true }),
  });
  // Section headings draw an accent rule under themselves.
  gsap.utils.toArray<HTMLElement>('.prose > h2, .section__title').forEach((h) => {
    gsap.fromTo(h, { '--rule': 0 }, { '--rule': 1, duration: 0.8, ease: 'power2.out', scrollTrigger: { trigger: h, start: 'top 88%', once: true } });
  });
}

/** The words of a paragraph light up as you scroll through it. */
function wordScrub(): void {
  gsap.utils.toArray<HTMLElement>('[data-scrub]').forEach((el) => {
    const words = (el.textContent ?? '').split(/\s+/).filter(Boolean);
    el.setAttribute('aria-label', words.join(' '));
    el.textContent = '';
    const spans = words.map((w) => {
      const s = document.createElement('span');
      s.className = 'scrub-word';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = `${w} `;
      el.appendChild(s);
      return s;
    });
    gsap.fromTo(
      spans,
      { opacity: 0.18 },
      { opacity: 1, ease: 'none', stagger: 0.1, scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: true } },
    );
  });
}

function parallaxIllustrations(): void {
  gsap.utils.toArray<HTMLElement>('[data-float]').forEach((el) => {
    gsap.fromTo(
      el,
      { y: 40 },
      { y: -40, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
  });
}

/** Colour of a CSS value as 0xRRGGBB, resolved by the browser. */
function colourOf(value: string, fallback: number): number {
  const probe = document.createElement('span');
  probe.style.color = value;
  document.body.appendChild(probe);
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(probe).color);
  probe.remove();
  return m ? (Number(m[1]) << 16) | (Number(m[2]) << 8) | Number(m[3]) : fallback;
}

async function heroNetwork(): Promise<void> {
  const el = document.querySelector<HTMLElement>('[data-vanta]');
  if (!el) return;
  const [vanta, THREE] = await Promise.all([import('vanta/dist/vanta.net.min'), import('three')]);
  // The UMD bundle arrives double-wrapped in some bundlers.
  const exported = vanta.default as unknown;
  const NET = (typeof exported === 'function' ? exported : (exported as { default: unknown }).default) as typeof vanta.default;
  let effect: { destroy(): void } | undefined;
  const mount = () => {
    effect?.destroy();
    const styles = getComputedStyle(document.documentElement);
    const heroStyles = getComputedStyle(el);
    const accent = colourOf(heroStyles.getPropertyValue('--hero-net').trim() || styles.getPropertyValue('--ys-accent-base').trim() || '#2f63ad', 0x2f63ad);
    const heroBg = colourOf(heroStyles.getPropertyValue('--hero-bg').trim() || '#f4f2ea', 0xf4f2ea);
    effect = NET({
      el,
      THREE,
      mouseControls: true,
      touchControls: false,
      gyroControls: false,
      minHeight: 200,
      minWidth: 200,
      scale: 1,
      scaleMobile: 1,
      color: accent,
      points: window.innerWidth < 700 ? 6 : 10,
      maxDistance: 22,
      spacing: 18,
      showDots: true,
      backgroundAlpha: 0,
      // Lines fade toward this colour, so it must match what the canvas sits on.
      backgroundColor: heroBg,
    });
  };
  mount();
  // Re-colour when the theme changes.
  new MutationObserver(mount).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ys-theme', 'data-ys-accent'] });
  document.addEventListener('visibilitychange', () => (document.hidden ? effect?.destroy() : mount()));
}

export function startMotion(): void {
  if (reduced()) return;
  gsap.registerPlugin(ScrollTrigger);
  document.documentElement.classList.add('motion-on');
  startLenis();
  progressBar();
  heroEntrance();
  reveals();
  wordScrub();
  proseReveals();
  parallaxIllustrations();
  void heroNetwork().catch(() => undefined); // The page is complete without the background.
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
