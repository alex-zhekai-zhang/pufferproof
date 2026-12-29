// Hand-made 16×16 sea creatures. Rows of 8 are mirrored; rows of 16 are drawn as is.
// k outline, a main, b shade, c light, w white, e eye, p accent
const ART = [
  { name: 'crab', pal: { a: '#ff6b4a', b: '#c23a38', c: '#ffb08a' }, px: ['........', '.kk.kk..', 'kcakcak.', 'kaakaak.', 'kbaaabk.', '.kbabk..', '..kbk.kk', '...kkkwe', '..kkcakk', '.kaccaaa', 'kbaaaaaa', 'kbaaakkk', '.kbbaaaa', '..kkkkkk', '.kbk.kbk', '..k...k.'] },
  { name: 'octopus', pal: { a: '#a06bff', b: '#6a3ccc', c: '#d0b0ff' }, px: ['........', '....kkkk', '...kccaa', '..kccaaa', '..kcaaaa', '..kaaaaa', '..kaawea', '..kaaeea', '..kbaaaa', '..kbbaak', '.kkabbaa', 'kabkabba', 'kakkabka', 'kbk.kakk', '.kakkbak', '..kk.kk.'] },
  { name: 'clownfish', pal: { a: '#ff9a2e', b: '#d9641e', c: '#ffcf70' }, px: ['................', '......kkkk......', '.....kaaaak.....', '.kk.kkcaaakkk...', 'kaakcwwcaaaawk..', 'kbaawwwkaaawwck.', '.kaakwwaaaaawwwk', '.kbaawwaaaaakwek', '.kbaawwaaaaakeek', '.kaabwwbaaaawwak', 'kbaabwwbbaaawakk', 'kbakkbwbbbaaakk.', '.kk..kkkkbbkk...', '.......kbbk.....', '........kk......', '................'] },
  { name: 'jellyfish', pal: { a: '#ff7fc0', b: '#c9428c', c: '#ffc4e4' }, px: ['.....kkk', '...kkccc', '..kcccaa', '.kccaaaa', '.kcaaaaa', 'kcaaweaa', 'kaaaeeaa', 'kbaaaaaa', 'kbbakkba', '.kkbkkkb', '..kpk.kp', '..kpk.kp', '.kpk..kp', '..kpk.kp', '..kpk..k', '...k....'] },
  { name: 'whale', pal: { a: '#3f8ff0', b: '#2457b0', c: '#9fd0ff' }, px: ['..........p.p...', '...........p....', '..kk.......p....', '.kaakkk..kkkkk..', '.kbak.kakaaaaakk', '..kbakkaaacaaaak', '...kbaaaacaaaaak', '...kbaaaaaaakwak', '...kbaaaaaaakeak', '...kbbaaaaaaaaak', '....kbbaaawwwwwk', '....kkbbwwwwwwk.', '.....kkkbkwwkk..', '.......kbbkk....', '........kk......', '................'] },
  { name: 'turtle', pal: { a: '#7ed957', b: '#3f9440', c: '#c4f58a', p: '#c98a3c' }, px: ['......kk', '.....kaa', '.....kwe', '.....kaa', '.kkkkkba', 'kaakkppp', 'kaakpckp', 'kbkpckpp', '.kkpkppc', '..kpppkc', '..kpkpkk', '.kkkpppp', 'kaakkpkp', 'kbak.kkp', '.kk....k', '........'] },
  { name: 'starfish', pal: { a: '#e0559c', b: '#a02f78', c: '#ffa0c8' }, px: ['.......k', '......ka', '......kc', '.....kca', '.....kaa', 'kkkkkkaa', 'kcccaaaa', '.kbaaawe', '..kbaaee', '...kaaaa', '...kaaak', '..kaaaaa', '..kaaabb', '.kaabbkk', '.kbbkk..', '..kk....'] },
  { name: 'nautilus', pal: { a: '#f4ead2', b: '#c9a679', c: '#ffffff', p: '#e0633a' }, px: ['................', '....kkkkkk......', '...kpaappakk....', '..kaappaappak...', '.kpaaaapaaapak..', '.kpppkkkaaappak.', 'kaapkbbakkpaaak.', 'kaakbkkbakpppak.', 'kppkbakbakaakkk.', 'kapakbbakaakwekk', '.kaakkkkaaakeepk', '.kpaaapppakppppkp', '..kppaaakkpkpkpk', '...kkkkk.kpkpkp.', '..........k.k.k.', '................'] },
  { name: 'angler', pal: { a: '#2fae9c', b: '#1a6e70', c: '#8af0d0', p: '#fff27a' }, px: ['.........kkkk...', '........k....k..', '.......k....kpk.', '....kkkkkk..kppk', '...kaaccaakk.kk.', 'k..kaaaaaaaak...', 'akkbaaaaakkaak..', 'bakbaaaaakwwkak.', 'kaabaaaaakwekak.', '.kabbaaaaakkaaak', 'kabbbaaawkwkwkwk', 'bakkbbakkkkkkkk.', 'kk..kbbawkwkwk..', '.....kkbbbbbk...', '.......kkkkk....', '................'] },
  { name: 'puffling', pal: { a: '#b8c4d8', b: '#7584a6', c: '#eef4ff' }, px: ['k...k..k', '.k..kkkk', '..kkcccc', 'k.kcccaa', '.kkcaaaa', '..kaaaaa', 'kkcaweaa', '.kaaeeaa', '.kaaaaaa', 'kkbaaakk', '.kbwwwkk', '..kbwwww', '.kkkbbww', 'k..kkkkk', '..k...k.', '.k....k.'] },
];
const INK = '#080d26';
export const LOOKS = ART.map((s) => s.pal.a);
const urls = [];
function url(i) {
  if (urls[i]) return urls[i];
  const s = ART[i], c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d');
  const pal = { k: INK, w: '#ffffff', e: '#080d26', p: s.pal.a, ...s.pal };
  s.px.forEach((r, y) => { const row = r.length === 8 ? r + [...r].reverse().join('') : r; [...row].forEach((ch, q) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(q, y, 1, 1); } }); });
  return (urls[i] = c.toDataURL());
}
export const avatar = (look) => `<img class="sprite" alt="" draggable="false" src="${url(Math.abs(look | 0) % ART.length)}">`;
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16 - .5);
export const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
