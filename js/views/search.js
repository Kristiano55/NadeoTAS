import { esc, fmtValue } from '../format.js';
import { search } from '../data.js';
import { heading, href, recordMeta, empty } from '../ui.js';

export function render(site, args, q) {
  const query = q.q || '';
  const box = document.querySelector('#site-search [name=q]');
  if (box && document.activeElement !== box) box.value = query;
  const { maps, players } = search(site, query);
  const html = `<section class="wrap">
    ${heading(`Search${query ? ': “' + query + '”' : ''}`, '', 'h1')}
    ${query.trim().length < 2 ? empty('Type at least two letters in the search box above.') : !maps.length && !players.length ? empty(`Nothing matches “${query}”. Try part of a map name (A08, StadiumB3) or a TASer’s name.`) : `
    <div class="cols-2">
      <section><h3 class="sub-head">TASers <span class="muted">${players.length}</span></h3>
        ${players.length ? `<ul class="kv">${players.map((p) => `<li><a href="${href.player(p)}">${esc(p.name)}</a><span>${p.tases} TASes</span></li>`).join('')}</ul>` : '<p class="note">No TASers.</p>'}</section>
      <section><h3 class="sub-head">Maps <span class="muted">${maps.length}${maps.length === 50 ? '+' : ''}</span></h3>
        ${maps.length ? `<ul class="kv">${maps.map((r) => `<li><span><a href="${href.map(r)}">${esc(r.name)}</a> <small class="muted">${recordMeta(site, r)}</small></span><span class="c-num">${r.tas ? fmtValue(r.tas.v, r.kind) : 'No TAS'}</span></li>`).join('')}</ul>` : '<p class="note">No maps.</p>'}
        ${maps.length === 50 ? `<p><a href="${href.records({ q: query })}">See every matching map</a></p>` : ''}</section>
    </div>`}
  </section>`;
  return { html, title: 'Search' };
}
