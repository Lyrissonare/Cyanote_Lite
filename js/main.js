/* Cyanote SPA bootstrap: theme + router (public site only) */
import { initTheme } from './theme.js';
import { initCursorGlow } from './cursor-glow.js';
import { escapeHtml } from './util.js';
import { icon } from './icons.js';
import { renderHome } from './pages/home.js';
import { renderPosts } from './pages/posts.js';
import { renderArticle } from './pages/article.js';
import { renderCategories } from './pages/categories.js';
import { renderTags } from './pages/tags.js';
import { renderArchive } from './pages/archive.js';
import { renderAbout } from './pages/about.js';

initTheme();
initCursorGlow();
/* The splash was started by the inline loader in index.html, before this
   module graph was even fetched. Here we only hand it the app's readiness
   once the first screen has something to show. */
const splashReady = window.__cyanoteSplashReady || Promise.resolve(() => {});

const routes = [
  { match: (s) => s.length === 0, page: renderHome, nav: 'home', title: 'Cyanote' },
  { match: (s) => s[0] === 'posts', page: renderPosts, nav: 'posts', title: '文章 — Cyanote' },
  { match: (s) => s[0] === 'post' && s.length >= 2, page: renderArticle, nav: 'posts', title: '文章 — Cyanote' },
  { match: (s) => s[0] === 'categories', page: renderCategories, nav: 'categories', title: '分类 — Cyanote' },
  { match: (s) => s[0] === 'tags', page: renderTags, nav: 'tags', title: '标签 — Cyanote' },
  { match: (s) => s[0] === 'archive', page: renderArchive, nav: 'archive', title: '归档 — Cyanote' },
  { match: (s) => s[0] === 'about', page: renderAbout, nav: 'about', title: '关于 — Cyanote' },
  { match: () => true, page: renderHome, nav: 'home', title: 'Cyanote' },
];

let routeSeq = 0;

function setActiveNav(nav) {
  document.querySelectorAll('.site-nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.nav === nav);
  });
}

async function route() {
  const seq = ++routeSeq;
  const isCurrent = () => seq === routeSeq;
  const setTitle = (title) => {
    if (isCurrent()) document.title = title;
  };
  const hash = decodeURIComponent(location.hash.slice(1) || '/');
  const [path, qs] = hash.split('?');
  const segs = path.split('/').filter(Boolean);
  const query = new URLSearchParams(qs || '');
  const found = routes.find((r) => r.match(segs));

  setActiveNav(found.nav);
  setTitle(found.title);
  window.scrollTo({ top: 0 });
  const app = document.getElementById('app');
  app.innerHTML = '<div class="loading">加载中</div>';
  const params = segs[0] === 'post' ? { slug: segs[1] } : {};

  try {
    await found.page(app, params, query, { isCurrent, setTitle });
  } catch (err) {
    if (!isCurrent()) return;
    console.error(err);
    const missing = params.slug && err && err.message === '文章不存在';
    setTitle(missing ? '文章不存在 — Cyanote' : '加载失败 — Cyanote');
    app.innerHTML = `<div class="empty">${icon('wave', 56, 'ei')}${escapeHtml(err.message || '加载失败')}<br /><a href="#/">返回首页</a></div>`;
  }
}

window.addEventListener('hashchange', route);
/* the ripple only opens once the first screen has something to show; the
   splash's own boot cap still opens it if the app never gets this far */
window.__cyanoteAppStarted = true;
window.__cyanoteSplashAppStart?.();
route()
  .then(
    () => splashReady.then((reveal) => reveal()),
    () => splashReady.then((reveal) => reveal())
  )
  .then(() => {
    /* the mode pane stays shut until the route has something to show, so the
       window never opens onto the loading placeholder */
    if (window.__cyanoteModeReveal) window.__cyanoteModeReveal();
  });
