import { esc, fmtValue, fmtNum } from '../format.js';
import { missingFromSheet } from '../data.js';
import { heading, href, gameName, people, ext, empty } from '../ui.js';

const ENTRIES = [['tas', 'TAS'], ['rta', 'RTA']];
const KINDS = { replay: 'replay', inputs: 'inputs' };

/** Dead links on every map, alt categories included: [record, "TAS replay", url]. */
function deadLinks(site) {
  const out = [];
  for (const r of site.records) {
    for (const [k, label] of ENTRIES) {
      for (const [kind, name] of Object.entries(KINDS)) if (r[k]?.links[`${kind}Dead`]) out.push([r, `${label} ${name}`, r[k].links[kind]]);
    }
    for (const h of r.history || []) {
      for (const [kind, name] of Object.entries(KINDS)) if (h.links?.[`${kind}Dead`]) out.push([r, `${h.cat} ${fmtValue(h.v, r.kind)} ${name}`, h.links[kind]]);
    }
  }
  return out;
}

/** Hand fixes from data/overrides.json, so it's always visible what differs from the sheet. */
function overrides(site) {
  const o = site.overrides || {};
  const byId = new Map(site.records.map((r) => [r.id, r]));
  const rows = [
    ...(o.samePlayer || []).map((names) => ['Same TASer', names.map(esc).join(' = ')]),
    ...Object.entries(o.alt || {}).map(([id, alt]) => ['Counted as ' + (alt ? 'alternate' : 'standard'), byId.has(id) ? mapCell(site, byId.get(id)) : esc(id)]),
    ...(o.hide || []).map((id) => ['Hidden from the site', esc(id)]),
  ];
  if (!rows.length) return '';
  return `<section>${heading('Hand fixes', `<span class="aside">${fmtNum(rows.length)}</span>`)}
      <p class="note">Set in the site’s <code>data/overrides.json</code>, on top of what the sheet says.</p>
      <ul class="kv">${rows.map(([what, v]) => `<li><span>${what}</span><span>${v}</span></li>`).join('')}</ul></section>`;
}

const mapCell = (site, r) => `<a href="${href.map(r)}">${esc(r.name)}</a> <small class="muted">${gameName(site, r.game)}${r.cat !== 'Standard' ? ` · ${esc(r.cat)}` : ''}</small>`;

export function render(site) {
  const checks = site.checks || [];
  const byId = new Map(site.records.map((r) => [r.id, r]));
  const missing = missingFromSheet(site);
  const dead = deadLinks(site);
  const games = site.games.map((g) => [g, dead.filter(([r]) => r.game === g.id)]).filter(([, d]) => d.length);

  const html = `<section class="wrap">
    ${heading('Sheet checks', '', 'h1')}
    <p class="intro">Things the sheet’s maintainers may want to fix, found by the update that runs every four hours. Every map is checked, alt categories included.</p>

    <section>${heading('Possible mistakes', `<span class="aside">${fmtNum(checks.length)}</span>`)}
      ${checks.length ? `<div class="table-wrap"><table class="plain"><thead><tr><th scope="col">Map</th><th scope="col">Issue</th></tr></thead>
        <tbody>${checks.map((c) => byId.get(c.id) && `<tr><td>${mapCell(site, byId.get(c.id))}</td><td>${esc(c.issue)}</td></tr>`).join('')}</tbody></table></div>` : empty('Nothing found.')}</section>

    <section>${heading('Possibly missing from the sheet', `<span class="aside">${fmtNum(missing.length)}</span>`)}
      <p class="note">TMTAS Exchange has a faster run than the sheet lists, or a run on a map with no TAS in the sheet.</p>
      ${missing.length ? `<div class="table-wrap"><table class="plain"><thead><tr><th scope="col">Map</th><th scope="col" class="c-num">Sheet</th><th scope="col" class="c-num">TMTAS</th><th scope="col">TMTAS by</th><th scope="col">Upload</th></tr></thead>
        <tbody>${missing.map((r) => `<tr><td>${mapCell(site, r)}</td><td class="c-num">${r.tas ? fmtValue(r.tas.v, r.kind) : '–'}</td><td class="c-num"><b>${fmtValue(r.tmtas.v, r.kind)}</b></td>
          <td>${esc(r.tmtas.by || '')}</td><td>${r.tmtas.url ? ext(r.tmtas.url, 'TMTAS') : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('Nothing found.')}</section>

    ${overrides(site)}

    <section>${heading('Dead replay and input links', `<span class="aside">${fmtNum(dead.length)}</span>`)}
      <p class="note">The host answered “not found”: the file was removed or made private. Map pages show these as “gone”. The site never asks for a dead link again; a new link in the sheet is picked up at the next update.</p>
      ${games.length ? games.map(([g, d]) => `<details class="dead-list"><summary>${esc(g.short)} <span class="muted">${fmtNum(d.length)}</span></summary>
        <ul class="kv">${d.map(([r, what, url]) => `<li><span>${mapCell(site, r)}</span><span>${ext(url, what)}</span></li>`).join('')}</ul></details>`).join('') : empty('No dead links.')}</section>
  </section>`;
  return { html, title: 'Sheet checks' };
}

/** Dead links and TMTAS details of every game. */
export const needs = (site) => site.games.map((g) => g.id);
