# Pufferproof

A multiplayer math party game, inspired by Krillion's Puffer Party. Name a theorem, pass the pufferfish, and don't be holding it when it pops. The more obscure the answer, the more it's worth.

**Play:** https://alex-zhekai-zhang.github.io/pufferproof/

## How it works

- Plain HTML, CSS and JavaScript. No build step, no server.
- One player's browser runs the game (`js/engine.js`). If they leave, the next player's browser takes over (`js/room.js`).
- Messages travel over free public MQTT relays (`js/net.js`). Names and answers are not private, so don't type anything personal.
- Answer lists come from [Wikidata](https://www.wikidata.org) (CC0). Rarity is based on how many Wikipedia languages cover the topic.

## Development

    python3 -m http.server 8000   # then open http://localhost:8000
    node --test                   # rules, prompts and autocorrect
    node tools/live.mjs           # three players over the real relays
    node tools/pacing.mjs         # simulated game lengths

To refresh the answer lists:

    node tools/build-lists.mjs a.json && node tools/build-named-after.mjs b.json && node tools/pack-lists.mjs a.json b.json
