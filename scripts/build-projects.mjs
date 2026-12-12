/*
  Builds one real web page per project, plus a "see all projects" page:
    projects/<slug>.html   one file for every visible project
    projects.html          the index of all projects
    sitemap.xml            project pages are added to it (run build-catalogue.mjs first)

  Run:  node scripts/build-projects.mjs        (Node 18 or newer, nothing to install)
  Site address (for links and the sitemap), first match wins: SITE_URL env, CNAME file, or GitHub Actions repo name.
  Everything inside projects/ is generated: edit projects in the admin page, not these files.
*/
import {readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, join} from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CFG = new Function(readFileSync(join(root, "config.js"), "utf8") + "\nreturn CFG;")();
if (!CFG.SUPABASE_URL) { console.error("config.js has no SUPABASE_URL"); process.exit(1); }

async function fetchAll(table, query) {
  const h = {apikey: CFG.SUPABASE_KEY, Authorization: "Bearer " + CFG.SUPABASE_KEY, Prefer: "count=exact"};
  let out = [], total = Infinity;
  while (out.length < total) {
    const r = await fetch(`${CFG.SUPABASE_URL}/rest/v1/${table}?${query}&limit=1000&offset=${out.length}`, {headers: h});
    if (!r.ok) throw new Error(`${table}: HTTP ${r.status}`);
    const rows = await r.json(), m = /\/(\d+)$/.exec(r.headers.get("content-range") || "");
    total = m ? +m[1] : (rows.length < 1000 ? out.length + rows.length : Infinity);
    if (!rows.length) break;
    out = out.concat(rows);
  }
  return out;
}
const all = await fetchAll("projects", "select=*&order=sort,created_at.desc,id");
const S = {};
try { (await fetchAll("settings", "select=*&order=key")).forEach(x => S[x.key] = x.value); } catch (e) {}
const v = (k, d) => (S[k] || "").trim() || d || "";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const th = u => /\/product-images\//.test(u) && !/\/brand\//.test(u) ? u.replace(/\/([^\/]+)$/, "/t/$1") : u;
const mk = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
const lines = s => String(s || "").split(/\n/).map(x => x.trim()).filter(Boolean);

let site = (process.env.SITE_URL || "").trim().replace(/\/+$/, "");
if (!site && existsSync(join(root, "CNAME"))) site = "https://" + readFileSync(join(root, "CNAME"), "utf8").trim();
if (!site && process.env.GITHUB_REPOSITORY) {
  const [o, r] = process.env.GITHUB_REPOSITORY.split("/");
  site = r.toLowerCase() === `${o.toLowerCase()}.github.io` ? `https://${o}.github.io` : `https://${o}.github.io/${r}`;
}
const abs = p => site ? `${site}/${p}` : p;

const company = v("company", CFG.COMPANY), wa = v("whatsapp", CFG.WHATSAPP).replace(/\D/g, "");
const phone = v("phone"), address = v("address"), hours = v("hours");
const accent = /^#[0-9a-f]{6}$/i.test(v("accent")) ? v("accent") : "#FDB515", logo = v("logo", "logo.png");
const SV = {planning: "Kitchen planning", fabrication: "Equipment fabrication"};
const svcOf = p => p.service === "both" ? ["planning", "fabrication"] : SV[p.service] ? [p.service] : [];

/* visible projects, each with a safe unique file name */
const used = new Set(), list = [];
for (const p of all.filter(x => x.active !== false)) {
  let s = mk(p.slug) || mk(p.title) || "project-" + String(p.id || list.length).replace(/[^a-z0-9]/gi, "").slice(0, 6).toLowerCase(), b = s, n = 2;
  while (used.has(s)) s = b + "-" + n++;
  used.add(s);
  list.push({...p, _slug: s, _imgs: (p.images || []).filter(Boolean), _labels: p.image_labels || []});
}

const CSS = `:root{--a:${accent};--ink:#E9ECEE;--mut:#AEB6BC;--bg:#0B0B0C;--card:#151517;--line:#2C2C30}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:var(--bg);color:var(--ink);font:400 16px/1.6 Barlow,system-ui,sans-serif}
a{color:var(--a)}a:focus-visible,button:focus-visible{outline:3px solid var(--a);outline-offset:2px}
h1,h2,h3{font-family:"Barlow Condensed",Impact,sans-serif;line-height:1.05;margin:0}
header{display:flex;flex-wrap:wrap;gap:10px 24px;align-items:center;padding:12px 20px;border-bottom:2px solid var(--a);background:#0A0A0B}
header img{height:42px;width:auto;display:block}header nav{margin-left:auto;display:flex;gap:18px;flex-wrap:wrap}header nav a{color:#fff;text-decoration:none}
main{max-width:1100px;margin:0 auto;padding:20px 16px 56px}
.crumb{font-size:14px;color:var(--mut);margin:0 0 14px}.crumb a{color:var(--mut)}
h1{font-size:clamp(34px,5vw,56px)}h2{font-size:30px;margin:34px 0 12px;padding-bottom:6px;border-bottom:3px solid var(--a)}
.hero{position:relative;margin:0;border-radius:10px;overflow:hidden;background:linear-gradient(135deg,#26262a,#101012);border:1px solid var(--line);aspect-ratio:16/8;max-height:540px}
.hero a,.hero .ph{display:block;width:100%;height:100%}.hero img{width:100%;height:100%;object-fit:cover;display:block}
.hero .ph{display:grid;place-items:center;font:700 140px "Barlow Condensed",sans-serif;color:rgba(253,181,21,.25)}
.hero::after{content:"";position:absolute;inset:auto 0 0 0;height:45%;background:linear-gradient(to top,rgba(0,0,0,.85),transparent);pointer-events:none}
.hero figcaption{position:absolute;z-index:1;left:12px;top:12px;background:rgba(0,0,0,.7);color:#fff;font-size:13px;padding:3px 11px;border-radius:999px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 0;padding:0;list-style:none}
.chips li{padding:4px 13px;border:1px solid var(--line);border-radius:999px;background:var(--card);font-size:14px}
.chips li.s{background:var(--a);color:#111;border-color:var(--a);font-weight:600}
.lead p{max-width:70ch;color:#D5DBDF;margin:0 0 12px;font-size:18px}
.gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;margin:0;padding:0}
.gal figure{position:relative;margin:0;border-radius:8px;overflow:hidden;background:#111;border:1px solid var(--line)}
.gal a{display:block}.gal img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;transition:transform .5s}.gal a:hover img{transform:scale(1.05)}
.gal figcaption{position:absolute;left:8px;bottom:8px;background:rgba(0,0,0,.72);color:#fff;font-size:13px;padding:3px 10px;border-radius:999px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}.pair figure{position:relative;margin:0;border-radius:8px;overflow:hidden;border:1px solid var(--line);background:#111}
.pair a{display:block}.pair img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover}
.pair figcaption{position:absolute;left:8px;bottom:8px;background:rgba(0,0,0,.72);color:#fff;font-size:13px;padding:3px 10px;border-radius:999px}
.cta{margin:34px 0 0;padding:22px;border:1px solid var(--line);border-left:5px solid var(--a);border-radius:8px;background:var(--card)}
.btn{display:inline-block;padding:11px 20px;border-radius:6px;background:var(--a);color:#111;font-weight:600;text-decoration:none}
.btn.alt{background:transparent;color:#fff;border:1px solid var(--line)}
.pn{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:34px 0 0}.pn a{color:#fff;text-decoration:none;border:1px solid var(--line);border-radius:8px;padding:10px 16px;background:var(--card);max-width:48%}
.pn a:hover{border-color:var(--a)}.pn small{display:block;color:var(--mut)}
footer{max-width:1100px;margin:0 auto;padding:18px 16px 40px;border-top:1px solid var(--line);color:var(--mut);display:flex;flex-wrap:wrap;gap:6px 26px;font-size:14px}
dialog{border:0;padding:0;background:transparent;max-width:96vw;max-height:94vh;color:#fff}dialog::backdrop{background:rgba(0,0,0,.88)}
.lbw{position:relative;display:grid;gap:8px;justify-items:center}.lbw img{max-width:94vw;max-height:80vh;object-fit:contain;background:#000;border-radius:6px}
.lbw button{background:rgba(20,20,22,.9);color:#fff;border:1px solid var(--line);border-radius:999px;padding:8px 16px;cursor:pointer;font:inherit}
.lbw .r{display:flex;gap:10px;align-items:center}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px}
.card{position:relative;display:block;aspect-ratio:4/3;border-radius:10px;overflow:hidden;border:1px solid var(--line);background:linear-gradient(135deg,#26262a,#101012);color:#fff;text-decoration:none}
.card img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .6s}.card:hover img{transform:scale(1.07)}.card:hover{border-color:var(--a)}
.card::after{content:"";position:absolute;inset:0;background:linear-gradient(to top,rgba(0,0,0,.88),rgba(0,0,0,.1) 60%)}
.card .t{position:absolute;z-index:1;left:0;right:0;bottom:0;padding:14px 16px}.card b{display:block;font:700 28px "Barlow Condensed",sans-serif;line-height:1.05}.card span{color:#D5DBDF;font-size:14px}
.card .k{position:absolute;z-index:1;top:10px;left:10px;background:var(--a);color:#111;font-size:12px;font-weight:600;padding:2px 10px;border-radius:999px;text-transform:uppercase}
.flt{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}.flt button{font:600 14px Barlow,sans-serif;padding:7px 16px;border-radius:999px;cursor:pointer;color:#fff;background:var(--card);border:1px solid var(--line)}
.flt button.on{background:var(--a);color:#111;border-color:var(--a)}
@media(max-width:520px){.pair{grid-template-columns:1fr}}
@media(max-width:560px){.hero{aspect-ratio:4/3}.pn a{max-width:100%}h2{font-size:26px}}`;
const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Barlow:wght@400;500;600&display=swap" rel="stylesheet">`;
const head = (up, title, desc, canon, img, type) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${canon ? `<link rel="canonical" href="${esc(canon)}">\n` : ""}<meta name="theme-color" content="#0F0F10">
<meta property="og:type" content="${type}"><meta property="og:site_name" content="${esc(company)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
${canon ? `<meta property="og:url" content="${esc(canon)}">\n` : ""}${img ? `<meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">\n` : ""}<link rel="icon" href="${up}favicon.png">
${FONTS}
<style>${CSS}</style>
</head>`;
const top = up => `<header><a href="${up}index.html"><img src="${up}${esc(logo)}" alt="${esc(company)}"></a><nav><a href="${up}index.html">Home</a><a href="${up}projects.html">Projects</a><a href="${up}catalogue.html">Catalogue</a></nav></header>`;
const foot = () => `<footer>${[phone && `Call: <a href="tel:${esc(phone.replace(/[^\d+]/g, ""))}">${esc(phone)}</a>`, wa && `WhatsApp: <a href="https://wa.me/${wa}" rel="noopener">+${wa}</a>`, address && esc(address), hours && esc(hours)].filter(Boolean).map(x => `<span>${x}</span>`).join("")}</footer>`;
const meta = p => [p.kind, p.location, p.year].filter(Boolean).join(", ");

function page(p, i) {
  const url = abs(`projects/${p._slug}.html`), im = p._imgs, lb = p._labels, prev = list[i - 1], next = list[i + 1];
  const first = (p.description ? lines(p.description)[0] : "") || "";
  const desc = (first || `${svcOf(p).map(s => SV[s]).join(" and ") || "Kitchen project"}${p.location ? " in " + p.location : ""}${p.year ? " (" + p.year + ")" : ""} by ${company}.`).slice(0, 155);
  const fig = (u, k, cls) => `<figure class="${cls}" data-i="${k}"><a href="${esc(u)}" data-cap="${esc(lb[k] || "")}"><img ${k ? 'loading="lazy" ' : ""}decoding="async" src="${esc(k ? th(u) : u)}" data-f="${esc(u)}" onerror="this.onerror=null;this.src=this.dataset.f" alt="${esc(p.title + (lb[k] ? " - " + lb[k] : ""))}"></a>${lb[k] ? `<figcaption>${esc(lb[k])}</figcaption>` : ""}</figure>`;
  const isDone = x => /finish|complete|final|install|built|result/i.test(x || ""), isPlan = x => /layout|plan|drawing|3d|render|design/i.test(x || "") && !isDone(x);
  const pk = lb.findIndex((l, k) => im[k] && isPlan(l)), dk = lb.findIndex((l, k) => im[k] && isDone(l));
  const pf = k => `<figure><a href="${esc(im[k])}" data-k="${k}"><img loading="lazy" decoding="async" src="${esc(th(im[k]))}" data-f="${esc(im[k])}" onerror="this.onerror=null;this.src=this.dataset.f" alt="${esc(p.title + " - " + lb[k])}"></a><figcaption>${esc(lb[k])}</figcaption></figure>`;
  const pair = pk >= 0 && dk >= 0 && pk !== dk ? `<h2>From plan to kitchen</h2>\n<div class="pair">${pf(pk)}${pf(dk)}</div>\n` : "";
  const msg = encodeURIComponent(`Hi, I saw your ${p.title} project and I'm planning something similar.${site ? "\n" + url : ""}`);
  return head("../", `${p.title} | ${company}`, desc, site ? url : "", im[0] || "", "article") + `
<body>
${top("../")}
<main>
<p class="crumb"><a href="../index.html">Home</a> / <a href="../projects.html">Projects</a> / ${esc(p.title)}</p>
<h1>${esc(p.title)}</h1>
<ul class="chips">${svcOf(p).map(s => `<li class="s">${SV[s]}</li>`).join("")}${p.kind ? `<li>${esc(p.kind)}</li>` : ""}${p.location ? `<li>${esc(p.location)}</li>` : ""}${p.year ? `<li>${esc(p.year)}</li>` : ""}${p.client ? `<li>Client: ${esc(p.client)}</li>` : ""}</ul>
<div style="height:18px"></div>
${im[0] ? fig(im[0], 0, "hero") : `<div class="hero"><span class="ph">${esc(p.title.charAt(0))}</span></div>`}
${lines(p.description).length ? `<div class="lead" style="margin-top:22px">${lines(p.description).map(x => `<p>${esc(x)}</p>`).join("")}</div>` : ""}
${pair}${im.length > 1 ? `<h2>Photos</h2>\n<div class="gal">${im.slice(1).map((u, k) => fig(u, k + 1, "g")).join("")}</div>` : ""}
<div class="cta"><h2 style="border:0;margin:0 0 6px;padding:0">Planning something similar?</h2><p style="margin:0 0 14px;color:#D5DBDF">Tell us about your kitchen and we will help you plan it.</p>${wa ? `<a class="btn" href="https://wa.me/${wa}?text=${msg}" rel="noopener">Chat with us on WhatsApp</a> ` : ""}<a class="btn alt" href="../projects.html">See all projects</a></div>
<div class="pn">${prev ? `<a href="${prev._slug}.html"><small>&larr; Previous project</small>${esc(prev.title)}</a>` : "<span></span>"}${next ? `<a href="${next._slug}.html" style="text-align:right"><small>Next project &rarr;</small>${esc(next.title)}</a>` : ""}</div>
</main>
${foot()}
<dialog id="lb" aria-label="Photo viewer"><div class="lbw"><img alt=""><div class="c"></div><div class="r"><button class="p" type="button" aria-label="Previous photo">&larr;</button><span class="n"></span><button class="nx" type="button" aria-label="Next photo">&rarr;</button><button class="x" type="button">Close</button></div></div></dialog>
<script>(()=>{const f=[...document.querySelectorAll("figure[data-i] a")];if(!f.length)return;const d=document.getElementById("lb"),im=d.querySelector("img"),cp=d.querySelector(".c"),nn=d.querySelector(".n");let i=0;
const show=n=>{i=(n+f.length)%f.length;im.src=f[i].href;cp.textContent=f[i].dataset.cap||"";nn.textContent=(i+1)+" / "+f.length};
f.forEach((a,k)=>a.addEventListener("click",e=>{e.preventDefault();show(k);d.showModal()}));
document.querySelectorAll("a[data-k]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();show(+a.dataset.k);d.showModal()}));
d.querySelector(".x").onclick=()=>d.close();d.querySelector(".p").onclick=()=>show(i-1);d.querySelector(".nx").onclick=()=>show(i+1);
d.addEventListener("click",e=>{if(e.target===d)d.close()});d.addEventListener("keydown",e=>{if(e.key==="ArrowRight")show(i+1);if(e.key==="ArrowLeft")show(i-1)})})();</script>
</body>
</html>
`;
}

function index() {
  const svcs = [...new Set(list.flatMap(svcOf))], kinds = [...new Set(list.map(p => (p.kind || "").trim()).filter(Boolean))];
  const opts = svcs.map(s => ["s:" + s, SV[s]]).concat(kinds.map(k => ["k:" + k, k]));
  const title = `Our projects | ${company}`, desc = `Kitchens planned and equipment fabricated by ${company}: ${list.length} project${list.length === 1 ? "" : "s"}.`;
  const ld = site ? `<script type="application/ld+json">${JSON.stringify({"@context": "https://schema.org", "@type": "CollectionPage", name: title, url: abs("projects.html"), mainEntity: {"@type": "ItemList", itemListElement: list.map((p, i) => ({"@type": "ListItem", position: i + 1, name: p.title, url: abs(`projects/${p._slug}.html`)}))}}).replace(/</g, "\\u003c")}</script>\n` : "";
  return head("", title, desc, site ? abs("projects.html") : "", (list.find(p => p._imgs[0]) || {_imgs: []})._imgs[0] || "", "website") + `
<body>
${ld}${top("")}
<main>
<h1>Our projects</h1>
<p class="lead" style="margin-top:8px"><span style="color:#D5DBDF">Kitchens we have planned and equipment we have fabricated.</span></p>
${opts.length > 1 ? `<div class="flt" id="flt"><button type="button" class="on" data-f="">All</button>${opts.map(o => `<button type="button" data-f="${esc(o[0])}">${esc(o[1])}</button>`).join("")}</div>` : ""}
<div class="grid" id="grid">${list.map(p => `<a class="card" href="projects/${p._slug}.html" data-t="${esc(svcOf(p).map(s => "s:" + s).concat(p.kind ? ["k:" + p.kind.trim()] : []).join("|"))}">${p._imgs[0] ? `<img loading="lazy" decoding="async" src="${esc(th(p._imgs[0]))}" data-f="${esc(p._imgs[0])}" onerror="this.onerror=null;this.src=this.dataset.f" alt="${esc(p.title)}">` : ""}${p.kind ? `<span class="k">${esc(p.kind)}</span>` : ""}<span class="t"><b>${esc(p.title)}</b><span>${esc([p.location, p.year].filter(Boolean).join(" · "))}</span></span></a>`).join("\n")}</div>
${list.length ? "" : "<p>Projects will appear here soon.</p>"}
</main>
${foot()}
<script>(()=>{const f=document.getElementById("flt");if(!f)return;f.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;f.querySelectorAll("button").forEach(x=>x.classList.toggle("on",x===b));document.querySelectorAll("#grid .card").forEach(c=>{c.hidden=!!b.dataset.f&&!c.dataset.t.split("|").includes(b.dataset.f)})})})();</script>
</body>
</html>
`;
}

/* write files: clear old generated pages first so deleted/hidden projects disappear */
const dir = join(root, "projects");
mkdirSync(dir, {recursive: true});
for (const f of readdirSync(dir)) if (f.endsWith(".html")) unlinkSync(join(dir, f));
writeFileSync(join(dir, ".gitkeep"), "");
list.forEach((p, i) => writeFileSync(join(dir, p._slug + ".html"), page(p, i)));
writeFileSync(join(dir, "index.json"), JSON.stringify({pages: list.map(p => p._slug)}));
writeFileSync(join(root, "projects.html"), index());
console.log(`projects.html and ${list.length} project page${list.length === 1 ? "" : "s"} written`);

/* sitemap: keep the existing entries, replace the project ones */
if (site) {
  const sm = join(root, "sitemap.xml");
  let xml = existsSync(sm) ? readFileSync(sm, "utf8") : `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${esc(abs(""))}</loc></url>\n</urlset>\n`;
  xml = xml.split("\n").filter(l => !/projects\.html|\/projects\//.test(l)).join("\n");
  const add = ["projects.html"].concat(list.map(p => `projects/${p._slug}.html`)).map(p => `  <url><loc>${esc(abs(p))}</loc></url>`).join("\n");
  writeFileSync(sm, xml.replace("</urlset>", add + "\n</urlset>"));
  console.log("sitemap.xml updated");
} else console.warn("No site address found: sitemap not updated (set SITE_URL).");
