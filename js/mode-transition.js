/* Mode transition — one window pane carries the last frame of a document into
   the first frame of the next one.

   index.html and window.html are separate documents, so the only thing that
   can cross the reload is what was written before it: the pane's tone and the
   moment it was armed. The veil itself lives in both documents' markup on
   purpose — an external stylesheet would arrive after the first paint and the
   reader would see the bare page before the pane appeared.

   Leave (520ms): the pane grows out of the clicked button, or two halves shut
   from both sides. Navigation starts only once the veil is opaque, so the load
   is spent behind a still window instead of a white rectangle.

   Enter (580ms): the same pane holds for 180ms, then both halves slide apart
   and the next world is already underneath. */

const KEY = 'cyanote-mode-transition';
const TTL = 8000;
const LEAVE_MS = 520;
const GROW_MS = 460;
const SHUT_MS = 400;
const OPEN_DELAY = 120;
const OPEN_MS = 460;
const ENTER_MS = OPEN_DELAY + OPEN_MS + 80;
const MIN_HOLD = 180;

const html = document.documentElement;
const canAnimate = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

let veil = null;
let armed = false;
let armedAt = 0;
let revealed = false;
let leaving = false;

function findVeil() {
  if (!veil) veil = document.getElementById('mt-veil');
  return veil;
}

function prefersDark() {
  return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

/* The tone has to match what the destination will actually paint. window.html
   prefers an explicit Windows theme, then the classic theme it inherits, and
   only then the system; skipping that order hands a Daybreak reader a sheet of
   Nightfall ink. */
function windowTone() {
  try {
    const saved = localStorage.getItem('cyanote-window-theme-v1');
    const explicit = localStorage.getItem('cyanote-window-theme-explicit-v1') === '1';
    if ((saved === 'daybreak' || saved === 'nightfall') && explicit) {
      return saved === 'nightfall' ? 'ink' : 'paper';
    }
    const classic = localStorage.getItem('cyanote-theme');
    if (classic === 'dark') return 'ink';
    if (classic === 'light') return 'paper';
  } catch {
    /* storage blocked: the system preference is the last honest answer */
  }
  return prefersDark() ? 'ink' : 'paper';
}

function classicTone() {
  try {
    const classic = localStorage.getItem('cyanote-theme');
    if (classic === 'dark') return 'blue';
    if (classic === 'light') return 'day';
  } catch {
    /* storage blocked */
  }
  return prefersDark() ? 'blue' : 'day';
}

function storeIntent(to, tone) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ to, tone, at: Date.now() }));
  } catch {
    /* no storage: the reload still happens, just without the pane */
  }
}

function dropIntent() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing to clean */
  }
}

/* ---------- enter ---------- */

export function reveal() {
  if (!armed || revealed) return;
  revealed = true;
  const wait = Math.max(0, MIN_HOLD - (performance.now() - armedAt));
  window.setTimeout(() => {
    html.classList.add('mt-go');
    dropIntent();
    window.setTimeout(() => {
      html.removeAttribute('data-mt');
      html.classList.remove('mt-go');
    }, ENTER_MS);
  }, wait);
}

function armEnter() {
  if (!canAnimate) return;
  const state = html.getAttribute('data-mt') || '';
  if (!state.startsWith('in-')) return;
  armed = true;
  armedAt = performance.now();
  window.__cyanoteModeReveal = reveal;

  /* index.html needs the pane to stay shut until the hash route has rendered;
     window.html is already painted from its own markup. */
  if (window.__cyanoteModeHold) {
    window.setTimeout(reveal, 3500);
    return;
  }
  const go = () => requestAnimationFrame(() => requestAnimationFrame(() => reveal()));
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', go, { once: true });
  } else {
    go();
  }
}

/* ---------- leave ---------- */

function grow(solid, origin) {
  if (!solid) return;
  const rect = origin && origin.getBoundingClientRect ? origin.getBoundingClientRect() : null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let from = 'inset(47% 47% 47% 47% round 6px)';
  if (rect && rect.width > 0 && rect.height > 0) {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const pad = Math.max(12, Math.min(22, rect.width * 0.4));
    from = `inset(${Math.max(0, cy - pad)}px ${Math.max(0, vw - cx - pad)}px ${Math.max(0, vh - cy - pad)}px ${Math.max(0, cx - pad)}px round 6px)`;
  }
  solid.animate(
    [{ clipPath: from }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }],
    { duration: GROW_MS, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' }
  );
  /* the flat sheet hands over to the panes while it is still opaque */
  window.setTimeout(() => html.classList.add('mt-covered'), GROW_MS - 60);
}

function shut(el) {
  const left = el.querySelector('.mt-pane-l');
  const right = el.querySelector('.mt-pane-r');
  const opts = { duration: SHUT_MS, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'forwards' };
  if (left) left.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(0)' }], opts);
  if (right) right.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], opts);
}

function leave(to, href, link) {
  if (leaving) return;
  if (!canAnimate) {
    location.href = href;
    return;
  }
  const el = findVeil();
  if (!el) {
    location.href = href;
    return;
  }

  leaving = true;
  const tone = to === 'window' ? windowTone() : classicTone();
  storeIntent(to, tone);

  html.setAttribute('data-mt', 'out-' + tone);
  html.classList.add(to === 'window' ? 'mt-to-window' : 'mt-to-classic');

  if (to === 'window') grow(el.querySelector('.mt-solid'), link);
  else shut(el);

  /* if the navigation never happens the reader must get the page back */
  window.setTimeout(() => {
    if (!leaving) return;
    leaving = false;
    html.removeAttribute('data-mt');
    html.classList.remove('mt-to-window', 'mt-to-classic', 'mt-covered');
  }, 4000);

  window.setTimeout(() => {
    location.href = href;
  }, LEAVE_MS);
}

/* ---------- wiring ---------- */

function onClick(event) {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest ? event.target.closest('a[href]') : null;
  if (!link) return;

  if (link.hasAttribute('data-classic-return')) {
    event.preventDefault();
    leave('classic', link.getAttribute('href') || 'index.html#/', link);
    return;
  }

  const href = link.getAttribute('href') || '';
  if (/(^|\/)window\.html(?:[?#].*)?$/.test(href)) {
    event.preventDefault();
    leave('window', href, link);
  }
}

/* capture so the pane starts before any page-level handler runs */
document.addEventListener('click', onClick, true);

/* A page loaded straight from a bookmark has no intent but may still carry a
   stale one from a navigation the reader cancelled. */
if (!(html.getAttribute('data-mt') || '').startsWith('in-')) dropIntent();

armEnter();
