/* shared view helpers: meta cache, post cards, sidebar widgets (Butterfly-style) */
import { get } from './api.js';
import { escapeHtml, fmtDate, snippet, wordCount } from './util.js';
import { renderMarkdown } from './markdown.js';
import { icon } from './icons.js';

let metaCache = null;
let metaAt = 0;

export async function getMeta(force = false) {
  if (!metaCache || Date.now() - metaAt > 30000 || force) {
    metaCache = await get('/api/meta');
    metaAt = Date.now();
  }
  return metaCache;
}

export function invalidateMeta() {
  metaCache = null;
}

export function authorHTML(author) {
  const name = String(author || '').trim();
  if (!name) return '';
  const badge = /^DeepSeek\b/i.test(name)
    ? '<img class="deepseek-whale" src="vendor/deepseek.svg" alt="" width="17" height="17" />'
    : '';
  return `<span class="post-author">${badge}<span>${escapeHtml(name)}</span></span>`;
}

export function postCardHTML(article, { showExcerpt = true } = {}) {
  const date = article.publishedAt || article.updatedAt;
  const href = `#/post/${encodeURIComponent(article.slug)}`;
  const cats = article.categories
    .map((c) => `<a class="chip chip-sm" href="#/posts?category=${encodeURIComponent(c)}">${escapeHtml(c)}</a>`)
    .join('');
  const tags = article.tags
    .slice(0, 4)
    .map((t) => `<a class="chip chip-sm" href="#/posts?tag=${encodeURIComponent(t)}"># ${escapeHtml(t)}</a>`)
    .join('');
  const excerpt = article.excerpt || snippet(article.content, 150);
  const words = wordCount(article.content);
  return `
  <div class="post-card">
    <a class="post-card-link" href="${href}" aria-label="${escapeHtml(article.title)}"></a>
    <h3>${article.pinned ? '<span class="post-pin">置顶</span>' : ''}<a href="${href}">${escapeHtml(article.title)}</a></h3>
    ${
      showExcerpt && excerpt
        ? `<p class="excerpt">${escapeHtml(excerpt)}</p>`
        : ''
    }
    <div class="post-meta">
      <time>${fmtDate(date)}</time>
      ${cats ? `<span class="dot"></span>${cats}` : ''}
      ${tags ? `<span class="dot"></span>${tags}` : ''}
      ${words > 0 ? `<span class="words" title="字数">${words} 字</span>` : ''}
    </div>
  </div>`;
}

/** Spread the most-used tags through the cloud so the first row is not owned
    by the three largest words; order stays deterministic for identical data. */
function orderTagCloud(tags) {
  const n = tags.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(i % 2 === 0 ? tags[i >> 1] : tags[n - 1 - (i >> 1)]);
  }
  return out;
}

function tagCloudHTML(meta) {
  const tags = orderTagCloud(meta.tags.slice(0, 24));
  const counts = tags.map((t) => t.count);
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  return tags
    .map((t) => {
      const ratio = max === min ? 0.45 : (t.count - min) / (max - min);
      const size = (13 + ratio * 4).toFixed(1);
      const weight = Math.round(500 + ratio * 100);
      const mix = (ratio * 100).toFixed(1);
      const label = `${t.name}，${t.count} 篇文章`;
      return `<a href="#/posts?tag=${encodeURIComponent(t.name)}" style="--tag-size:${size}px;--tag-weight:${weight};--tag-mix:${mix}%" data-count="${t.count}" data-tag="${escapeHtml(t.name)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${escapeHtml(t.name)}</a>`;
    })
    .join('');
}

/** Light up a hovered/focused tag and its direct co-occurrence peers. The
    relation lists are loaded once with the sidebar; nothing is fetched here. */
export function initTagCloud(cloud, relations = {}) {
  if (!cloud) return;
  const links = [...cloud.querySelectorAll('a[data-tag]')];
  if (!links.length) return;
  const peers = new Map(links.map((a) => [a, new Set(relations[a.dataset.tag] || [])]));
  let hovered = null;
  let focused = null;
  let lastActive;
  const linkFrom = (target) => (target && typeof target.closest === 'function' ? target.closest('a[data-tag]') : null);
  const echo = (active) => {
    document.querySelectorAll('.post-card .chip.is-echo').forEach((el) => el.classList.remove('is-echo'));
    if (!active) return;
    const href = `#/posts?tag=${encodeURIComponent(active.dataset.tag)}`;
    document.querySelectorAll('.post-card .chip').forEach((el) => {
      if (el.closest('.dissolve-card, [inert]')) return;
      if (el.getAttribute('href') === href) el.classList.add('is-echo');
    });
  };
  const sync = () => {
    const active = hovered || focused;
    if (active === lastActive) return;
    lastActive = active;
    const activePeers = active ? peers.get(active) : null;
    cloud.classList.toggle('has-active', !!active);
    for (const a of links) {
      const isActive = a === active;
      a.classList.toggle('is-active', isActive);
      a.classList.toggle('is-related', !!active && !isActive && activePeers.has(a.dataset.tag));
    }
    echo(active);
  };
  cloud.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const a = linkFrom(e.target);
    if (!a || !cloud.contains(a)) return;
    hovered = a;
    sync();
  });
  cloud.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'touch') return;
    const a = linkFrom(e.target);
    if (!a || !cloud.contains(a) || a.contains(e.relatedTarget)) return;
    if (hovered === a) hovered = null;
    sync();
  });
  cloud.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return;
    hovered = null;
    sync();
  });
  cloud.addEventListener('focusin', (e) => {
    const a = linkFrom(e.target);
    if (!a || !cloud.contains(a)) return;
    focused = a;
    sync();
  });
  cloud.addEventListener('focusout', (e) => {
    const a = linkFrom(e.target);
    if (!a || !cloud.contains(a)) return;
    if (e.relatedTarget && cloud.contains(e.relatedTarget)) return;
    if (focused === a) focused = null;
    sync();
  });
}

function parseFriendLinks(json) {
  try {
    const arr = JSON.parse(json || '[]');
    return Array.isArray(arr) ? arr.filter((l) => l && l.name && /^https?:\/\//i.test(l.url)) : [];
  } catch {
    return [];
  }
}

function announcementWidgetHTML(settings) {
  if (settings.announcementsEnabled !== '1' || !(settings.announcements || '').trim()) return '';
  const { html } = renderMarkdown(settings.announcements);
  return `
    <div class="widget announcement-widget">
      <h4>${icon('megaphone', 16)}公告</h4>
      <div class="article-body widget-md">${html}</div>
    </div>`;
}

const ACCOUNT_ICONS = new Set(['bilibili', 'github', 'xhs']);

function parseSocialLinks(json) {
  try {
    const arr = JSON.parse(json || '[]');
    return Array.isArray(arr)
      ? arr.filter((l) => l && ACCOUNT_ICONS.has(l.icon) && l.name && /^https?:\/\//i.test(l.url))
      : [];
  } catch {
    return [];
  }
}

function accountsWidgetHTML(settings) {
  const links = parseSocialLinks(settings.socialLinks);
  if (!links.length) return '';
  return `
    <div class="widget accounts-widget">
      <h4>其他账号</h4>
      <div class="account-grid">
        ${links
          .map(
            (l) => `
          <a class="account-link account-link--${l.icon}" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(l.name)}" aria-label="${escapeHtml(l.name)}">
            <span class="account-icon">${icon(l.icon, 20)}</span>
            <span class="account-name">${escapeHtml(l.name)}</span>
          </a>`
          )
          .join('')}
      </div>
    </div>`;
}

function friendLinksWidgetHTML(settings) {
  if (settings.friendLinksEnabled !== '1') return '';
  const links = parseFriendLinks(settings.friendLinks);
  if (!links.length) return '';
  return `
    <div class="widget friend-links-widget">
      <h4>${icon('link', 16)}友情链接</h4>
      <ul class="widget-list">
        ${links
          .map(
            (l) =>
              `<li><a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(l.desc || l.name)}">${escapeHtml(l.name)}</a>${l.desc ? `<span class="fl-desc">${escapeHtml(l.desc)}</span>` : ''}</li>`
          )
          .join('')}
      </ul>
    </div>`;
}

/** Butterfly-style sidebar: 公告 + Windows 页入口 + 站点统计 + 分类 + 标签云 + 归档 + 友情链接 */
export function sidebarHTML(meta, settings = {}) {
  return `
  <aside class="sidebar">
    ${announcementWidgetHTML(settings)}
    <div class="widget windows-widget">
      <h4>Windows 模式</h4>
      <a class="windows-link" href="window.html">
        <span class="windows-link-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M12 9v11"/></svg></span>
        <span class="windows-link-text">
          <span class="windows-link-title">启用「Windows」</span>
          <span class="windows-link-desc">推开窗，在星星与飞鸟之间阅读。</span>
        </span>
      </a>
    </div>${statWidgetHTML(meta)}
    <div class="widget">
      <h4><a class="widget-head-link" href="#/categories"><span>分类</span>${icon('folder', 16)}</a></h4>
      <ul class="widget-list">
        ${meta.categories
          .slice(0, 10)
          .map(
            (c) =>
              `<li><a href="#/posts?category=${encodeURIComponent(c.name)}">${escapeHtml(c.name)}<span class="count">${c.count}</span></a></li>`
          )
          .join('')}
      </ul>
    </div>
    <div class="widget">
      <h4><a class="widget-head-link" href="#/tags"><span>标签云</span>${icon('tag', 16)}</a></h4>
      <div class="tag-cloud">${tagCloudHTML(meta) || '<span style="color:var(--text-3);font-size:13px">暂无标签</span>'}</div>
    </div>
    <div class="widget">
      <h4><a class="widget-head-link" href="#/archive"><span>归档</span>${icon('clock', 16)}</a></h4>
      <ul class="widget-list">
        ${meta.archive
          .map((y) => {
            const months = y.months.map((m) => `${Number(m.month)} 月`).join(' · ');
            return `<li><a href="#/archive">${y.year} 年<span class="count" title="${months}">${y.months.reduce((a, m) => a + m.count, 0)}</span></a></li>`;
          })
          .join('')}
      </ul>
    </div>
    ${accountsWidgetHTML(settings)}
    ${friendLinksWidgetHTML(settings)}
  </aside>`;
}

function statWidgetHTML(meta) {
  return `
    <div class="widget">
      <h4>站点统计</h4>
      <div class="stat-grid">
        <div class="stat-cell"><b>${meta.posts}</b><span>文章</span></div>
        <div class="stat-cell"><b>${meta.categories.length}</b><span>分类</span></div>
        <div class="stat-cell"><b>${meta.tags.length}</b><span>标签</span></div>
        <div class="stat-cell"><b>${meta.archive.length}</b><span>年份</span></div>
      </div>
    </div>`;
}

export async function renderSidebarInto(container) {
  try {
    const [meta, settings, relations] = await Promise.all([
      getMeta(),
      get('/api/settings').catch(() => ({})),
      get('/api/tag-relations').catch(() => ({})),
    ]);
    container.innerHTML = sidebarHTML(meta, settings);
    initTagCloud(container.querySelector('.tag-cloud'), relations || {});
  } catch {
    container.innerHTML = '';
  }
}

/** generic list page: renders header + optional filter box + list + pagination */
export function paginationHTML(page, total, pageSize) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return '';
  const link = (p, label, cls = '', disabled = false) =>
    disabled
      ? `<span class="disabled">${label}</span>`
      : `<a href="#" data-page="${p}" class="${cls}">${label}</a>`;
  let items = '';
  items += link(page - 1, '‹ 上一页', '', page <= 1);
  const win = 2;
  for (let p = Math.max(1, page - win); p <= Math.min(pages, page + win); p++) {
    items += p === page ? `<span class="current">${p}</span>` : link(p, p);
  }
  items += link(page + 1, '下一页 ›', '', page >= pages);
  return `<nav class="pagination">${items}</nav>`;
}
