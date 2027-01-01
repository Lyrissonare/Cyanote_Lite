import { get } from '../api.js';
import { postCardHTML, renderSidebarInto } from '../site.js';
import { icon } from '../icons.js';
import { mountDissolve } from '../dissolve.js';

export async function renderHome(app, _params, _query, ctx = {}) {
  const stale = () => ctx.isCurrent && !ctx.isCurrent();
  const settings = await get('/api/settings');
  if (stale()) return;

  const count = Math.min(Math.max(Number(settings.homeRecentCount) || 3, 1), 10);
  const data = await get(`/api/articles?pageSize=${count + 1}`);
  if (stale()) return;
  const full = data.items.slice(0, count);
  const ghost = data.items[count]; // the "half-drowned" card if there are more posts

  app.innerHTML = `
    <div class="layout">
      <div class="layout-main">
        <section class="hero">
          <h1 class="hero-name" lang="en">Cya<span class="blue">n</span>ote</h1>
          <p class="hero-ipa" lang="en">/ˈsaɪ.ə.noʊt/</p>
        </section>

        <h2 class="section-title">最新文章 <a class="more-link" href="#/posts">查看全部 →</a></h2>
        ${
          full.length
            ? full.map((a) => postCardHTML(a)).join('')
            : `<div class="empty">${icon('wave', 56, 'ei')}还没有文章</div>`
        }
        ${ghost ? dissolveCardHTML(ghost) : ''}
      </div>
      <div id="sidebar-slot"></div>
    </div>
  `;

  renderSidebarInto(app.querySelector('#sidebar-slot'));
  mountDissolve(app.querySelector('#home-dissolve'));
}

/** The teaser for "there is more": the next article sinks into the page — its
    card body is eroded into grains that drift away, with the CTA floating in
    the resulting mist. Only the CTA itself jumps to the full list. */
function dissolveCardHTML(article) {
  return `
    <div class="dissolve-wrap" id="home-dissolve">
      <div class="dissolve-card" inert aria-hidden="true">
        ${postCardHTML(article)}
      </div>
      <div class="dissolve-haze" aria-hidden="true"></div>
      <canvas class="dissolve-motes" aria-hidden="true"></canvas>
      <a class="dissolve-link" href="#/posts" aria-label="查看全部文章">
        <span class="dissolve-cta">${icon('spark', 20)}查看全部文章</span>
      </a>
    </div>`;
}
