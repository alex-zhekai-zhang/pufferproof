// Pop culture lists from Wikidata (CC0), through the QLever query service, which allows
// about 30 s of query time a minute, so this goes one at a time and waits when told to.
// Saves as it goes; a rerun only fetches what is missing. Run: node tools/build-pop.mjs pop.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const FILE = process.argv[2], out = existsSync(FILE) ? JSON.parse(readFileSync(FILE)) : {};
const PRE = 'PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wikibase: <http://wikiba.se/ontology#> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX skos: <http://www.w3.org/2004/02/skos/core#> ';
const vals = (v, q) => `VALUES ?${v} { ${q.map((x) => 'wd:' + x).join(' ')} } `;
const direct = (...q) => vals('c', q) + '?i wdt:P31 ?c .';
const inst = (q) => `?i wdt:P31/wdt:P279* wd:${q} .`;
const by = (p, ...q) => vals('m', q) + `?i ${p} ?m . `;
const FILM = 'VALUES ?c { wd:Q11424 wd:Q29168811 wd:Q202866 wd:Q24856 wd:Q506240 wd:Q18011172 wd:Q20650540 } ?i wdt:P31 ?c .';
const job = (q, more) => `?i wdt:P106 wd:${q} . ?i wdt:P31 wd:Q5 . ${more}`;
const roles = (n) => `{ SELECT ?i (COUNT(DISTINCT ?f) AS ?fs) WHERE { ?f wdt:P161 ?i . } GROUP BY ?i } FILTER(?fs >= ${n})`;
const named = (names) => `VALUES ?wl { ${names.flatMap((n) => [`${JSON.stringify(n)}@en`, `${JSON.stringify(n)}@mul`]).join(' ')} } ?w rdfs:label ?wl . ?w wikibase:sitelinks ?wn . FILTER(?wn > 60) `;
export const SONGS = ['Taylor Swift', 'The Beatles', 'Beyoncé', 'Rihanna', 'Drake', 'Ed Sheeran', 'Lady Gaga', 'Michael Jackson', 'Queen', 'Eminem', 'Ariana Grande', 'Madonna', 'Coldplay', 'Katy Perry', 'Kanye West', 'Billie Eilish', 'ABBA', 'Bruno Mars', 'Justin Bieber', 'The Weeknd', 'Britney Spears', 'Adele', 'Olivia Rodrigo', 'BTS', 'Kendrick Lamar', 'Sabrina Carpenter', 'Harry Styles', 'Elton John'];
const CAST = ['Tom Hanks', 'Leonardo DiCaprio', 'Tom Cruise', 'Meryl Streep', 'Brad Pitt', 'Scarlett Johansson', 'Samuel L. Jackson', 'Will Smith', 'Johnny Depp', 'Adam Sandler', 'Julia Roberts', 'Nicolas Cage', 'Keanu Reeves', 'Emma Stone', 'Matt Damon', 'Robert De Niro', 'Harrison Ford', 'Jim Carrey', 'Ryan Gosling', 'Margot Robbie', 'Dwayne Johnson'];
const DIRECT = ['Steven Spielberg', 'Christopher Nolan', 'Martin Scorsese', 'Alfred Hitchcock', 'Quentin Tarantino', 'Tim Burton', 'Ridley Scott', 'Stanley Kubrick'];
// name: [pattern, fewest Wikipedia languages, grouped by person?]
const Q = {
  songs: [named(SONGS) + '?i wdt:P175 ?w . VALUES ?c { wd:Q7366 wd:Q134556 wd:Q105543609 wd:Q55850593 wd:Q207628 } ?i wdt:P31 ?c .', 0, 1],
  cast: [named(CAST) + '?i wdt:P161 ?w . ?i wdt:P31 wd:Q11424 .', 5, 1], directed: [named(DIRECT) + '?i wdt:P57 ?w . ?i wdt:P31 wd:Q11424 .', 5, 1],
  disney: [by('wdt:P272', 'Q1047410', 'Q191224', 'Q127552') + FILM, 12], pixar: [by('wdt:P272', 'Q127552') + FILM, 12], ghibli: [by('wdt:P272', 'Q182950') + FILM, 8],
  bestpicture: [by('wdt:P166', 'Q102427') + FILM, 10], mcu: [by('wdt:P179|wdt:P8345|wdt:P1434', 'Q642878') + FILM, 12],
  hero: ['?m rdfs:label ?ul . VALUES ?ul { "Marvel Universe"@en "DC Universe"@en "Marvel Comics Universe"@en "Marvel Cinematic Universe"@en "Earth-616"@en "DC Comics universe"@en } ?i wdt:P1080 ?m . ?i wdt:P31/wdt:P279* wd:Q95074 .', 7], pokemon: [inst('Q3966183'), 0], movie: [direct('Q11424', 'Q29168811', 'Q202866', 'Q24856'), 22],
  tv: [direct('Q5398426', 'Q581714', 'Q1259759', 'Q117467246'), 12], sitcom: ['?i wdt:P136 wd:Q170238 . ' + inst('Q5398426'), 6], cartoon: [direct('Q581714', 'Q117467246'), 10],
  game: [direct('Q7889', 'Q7058673'), 10], anime: [direct('Q63952888', 'Q21198342', 'Q1107'), 9], band: [direct('Q215380', 'Q5741069', 'Q216337', 'Q641066', 'Q2088357', 'Q9212979', 'Q109940'), 20],
  singer: [job('Q177220', '?i wdt:P264 ?lab .'), 34], rapper: [job('Q2252262', '?i wdt:P264 ?lab .'), 12], actor: ['VALUES ?o { wd:Q33999 wd:Q10800557 wd:Q10798782 } ?i wdt:P106 ?o . ?i wdt:P31 wd:Q5 . ' + roles(8), 34], youtuber: [job('Q17125263', '?i wdt:P8687 ?subs . FILTER(?subs > 1500000)'), 4],
  comedian: [job('Q245068', ''), 16], boyband: [direct('Q216337'), 4], girlgroup: [direct('Q641066'), 4], boardgame: [inst('Q131436'), 5], musical: [by('wdt:P7937|wdt:P136|wdt:P31', 'Q2743') + 'MINUS { ?i wdt:P31 wd:Q5 }', 5], meme: [inst('Q2927074'), 4],
  restaurant: [inst('Q18534542'), 4], console: ['?i (wdt:P31|wdt:P279)/wdt:P279* wd:Q8076 .', 7],
};
const wait = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
async function run(n, tries = 4) {
  const [w, min, group] = Q[n], g = group ? '?wl ' : '';
  const q = `${PRE}SELECT ?i ${g}?s (MIN(?en) AS ?e) (MIN(?mu) AS ?u) (GROUP_CONCAT(DISTINCT ?x; separator="|") AS ?a) WHERE { { SELECT DISTINCT ?i ${g}?s WHERE { ${w} ?i wikibase:sitelinks ?s . FILTER(?s > ${min}) } } OPTIONAL { ?i rdfs:label ?en . FILTER(LANG(?en) = "en") } OPTIONAL { ?i rdfs:label ?mu . FILTER(LANG(?mu) = "mul") } OPTIONAL { ?i skos:altLabel ?x . FILTER(LANG(?x) = "en" || LANG(?x) = "mul") } } GROUP BY ?i ${g}?s`;
  const r = await fetch('https://qlever.dev/api/wikidata', { method: 'POST', signal: AbortSignal.timeout(60000), headers: { 'user-agent': 'list-builder/1.0', accept: 'application/sparql-results+json', 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query: q }) });
  if (!r.ok) { const t = await r.text(); if (r.status === 429 && tries && !/timed out/.test(t)) { await wait(Number(t.match(/retry in (\d+)s/)?.[1] || 8) + 1); return run(n, tries - 1); } throw new Error(`${r.status} ${t.replace(/\s+/g, ' ').slice(0, 160)}`); }
  const rows = (await r.json()).results.bindings.map((b) => ({ w: b.wl?.value, t: b.e?.value || b.u?.value, v: Number(b.s.value), a: b.a?.value ? b.a.value.split('|') : [] })).filter((x) => x.t).sort((a, b) => b.v - a.v);
  if (!group) return rows.map(({ t, v, a }) => ({ t, v, a }));
  const o = {}; for (const { w: k, ...x } of rows) (o[k] ||= []).push(x); return o;
}
for (const n of Object.keys(Q).filter((n) => !out[n])) {
  try {
    out[n] = await run(n); writeFileSync(FILE, JSON.stringify(out));
    console.log(n, Array.isArray(out[n]) ? `${out[n].length} | ${out[n].slice(0, 5).map((x) => x.t).join('; ')} … ${out[n].slice(-2).map((x) => x.t).join('; ')}` : Object.entries(out[n]).map(([k, l]) => `${k} ${l.length}`).join(', '));
  } catch (e) { console.log('FAILED', n, e.message); }
  await wait(1);
}
console.log('done');
