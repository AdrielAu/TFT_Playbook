# Patch data sources and permissions

Issue: AdrielAu/TFT_Playbook#2. Checked 2026-12-18 against live patch 19.2 (Set 19).

## Answer

- **Riot Data Dragon is enough for names, costs, icons and descriptions, and nothing more.** It has units, items, augments and traits for Set 19. It has no unit-to-trait links, no unit stats or abilities, no artifact flag and no hero-augment file. Use it as the base layer.
- **CommunityDragon cannot fill the gap for Set 19 today.** Its TFT file has stats, abilities and unit-to-trait links, but only up to Set 18. Its `latest`, `pbe` and `16.24` copies are identical in size and none contains Set 19 data.
- **Unit traits, artifacts and hero augments have to come from the maintainer's hand-kept data**, with Data Dragon supplying names and icons. Artifacts and hero augments can be identified from Data Dragon ids (below), but that is a naming convention, not a documented field.
- **Riot's policy allows a static playbook the player filters by hand.** It bans real-time advice from the player's game state and win rates for Legends. Registration is required for products.
- **Tiers and win rates from the three community sites: link only.** BunnyMuffins forbids scraping and reuse in writing. TFT Academy's terms are silent. MetaTFT's terms could not be found. None offers a documented public API.

## Riot: what Data Dragon contains

Source: [Riot TFT docs](https://developer.riotgames.com/docs/tft). Files sit at `https://ddragon.leagueoflegends.com/cdn/<version>/data/en_US/<file>`; versions come from [versions.json](https://ddragon.leagueoflegends.com/api/versions.json). The docs say Data Dragon is updated by hand after each patch, so it can lag. Latest version is 16.24.1 (file dated 15 Dec 2026). I downloaded it and counted.

| File | Entries | Fields per entry |
|---|---|---|
| [tft-champion.json](https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-champion.json) | 94 | `id`, `name`, `tier`, `cost`, `image` |
| [tft-item.json](https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-item.json) | 170 | `id`, `name`, `image` |
| [tft-augments.json](https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-augments.json) | 346 | `id`, `name`, `description`, `image` |
| [tft-trait.json](https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-trait.json) | 50 | `id`, `name`, `image` |

What this means:

- **Units:** 94 entries, 93 distinct names (two different Akali entries). Costs: 15 one-cost, 18 two-cost, 16 three-cost, 22 four-cost, 19 five-cost, 4 seven-cost (Baron Nashor, Rakan, Smeech, Sona; their `tier` is 5). Tibbers is listed at cost 3; it is probably a summon, which I did not confirm. There are no stats, no ability text, and no trait list per unit. The unit-to-trait link is missing.
- **Traits:** 50 entries with names and icons only. No breakpoints, no descriptions, no member list. Many are single-unit traits (ids ending `_UniqueTrait`); Seraphine has three trait variants.
- **Items:** 170 entries, names and icons only (no recipes, no stats). By id prefix: 31 `DA_Artifact*`, 10 `DA_Component*`, 4 `DA_Consumable*`; by name, 37 Radiant and 20 Emblem items. The artifact flag is not a field. Artifacts can be picked out by the `DA_Artifact` id prefix and the 31 names match the artifact set shown on [BunnyMuffins](https://bunnymuffins.lol/artifact-items/), but treat that as a convention to re-check each patch.
- **Augments:** 346 entries with a description (no unfilled `@variable@` placeholders). There is no tier (silver, gold, prismatic) or rarity field. Seven ids end `_HeroAugment` (Annie, Elise, Kennen, Lillia, Olaf, Renekton, Sett), so hero augments can be found by id, but there is no hero flag or hero-to-unit field beyond the id text.
- **Hero augments file:** `tft-hero-augments.json` returns 403 for 16.24.1, matching the Riot docs, which say it is no longer generated from Set 19.1 (1 Dec 2026) and that consumers should handle its absence. The seven `_HeroAugment` entries inside `tft-augments.json` are the only source in Data Dragon.
- Other files that exist (`tft-tactician`, `tft-arena`, `tft-regalia`, `tft-queues`) are cosmetic and not needed.

## CommunityDragon

Source: [`cdragon/tft/en_us.json`](https://raw.communitydragon.org/latest/cdragon/tft/en_us.json), 24,184,714 bytes, downloaded and parsed.

- **Shape:** top-level `items` (4,231 entries across all sets), `setData` (35 modes), `sets` (sets 1, 3, 7, 13 to 18). A set holds `champions`, `traits`, `augments`, `items`.
- **Per champion:** `apiName`, `name`, `cost`, `role`, `stats` (hp, armor, magic resist, damage, attack speed, mana, range, crit), `ability` (name, description, per-star variables), `traits` (the unit-to-trait link) and icons.
- **Gap:** the newest set in it is Set 18 (91 champions, 36 traits). Searching the whole file for `TFT19`, `DA_19` and `Set19` finds nothing. The `pbe` and `16.24` copies have the identical byte size and the same sets. So for Set 19 it fills nothing yet. Set 19 uses the new `DA_` ids (the new Unreal pipeline Riot describes), so the layout may change when CommunityDragon catches up. I did not find where it will publish Set 19 data.
- **Permission:** [CommunityDragon docs](https://github.com/CommunityDragon/Docs/blob/master/README.md) say it was "created under Riot Games' 'Legal Jibber Jabber' policy using assets owned by Riot Games", "has been acknowledged by Riot through the Riot Developer Portal", and Riot "does not endorse or sponsor" it. It has no licence or terms of use. The [Riot general policy](https://developer.riotgames.com/policies/general) says products "should use supported services from Riot Games for data ingestion" and does not mention community mirrors. So it is tolerated, not endorsed. The safest build is to fetch at build time, ship our own static JSON, and treat CommunityDragon as optional.

## Riot policy

- **General policy** ([source](https://developer.riotgames.com/policies/general), updated 29 May 2025): all products must be registered in, and audited through, the Developer Portal. Monetisation is allowed if registered, with a free tier (ads allowed) and transformative content if charging. The Riot legal boilerplate must be shown where players can see it. Do not put a production API key in code. A site with no player data lookups uses no API key, but registration is still stated as required for "all products".
- **TFT policy** ([source](https://developer.riotgames.com/docs/tft#game-policy), linked from the [game-specific index](https://developer.riotgames.com/policies/game-specific), which has no rules of its own):
  - "Having a static recommendation for a player pre-game is acceptable."
  - "An app cannot make suggestions based on the player's current game state."
  - "Products cannot display win rates for Legends and Legend-based Augments."
  - Products "may not provide information that was not available prior to the game"; augment statistics available before the game are allowed.
  - Apps cannot track opponents or show lobby stats during a game.
  - Products should increase, not reduce, the variety of game decisions.
- **Fit for this product:** a static playbook the player filters by hand, with no game connection, matches the "static recommendation" wording. Win rates for compositions and augments are not banned; Legends and Legend-based augments are. Whether a Developer Portal audit expects a registered product page for a site with no API calls is not stated.

## Community sites

| | BunnyMuffins | TFT Academy | MetaTFT |
|---|---|---|---|
| Tiers | [Comps S/A/B/C](https://bunnymuffins.lol/meta/) (patch 19.2); [openers](https://bunnymuffins.lol/openers/) with hard-force and conditional lists and unit tiers; [augment](https://bunnymuffins.lol/augments/) and [artifact](https://bunnymuffins.lol/artifact-items/) pages | [Comps S/A/B/C/X](https://tftacademy.com/tierlist/comps) (patch 19.2), plus [items](https://tftacademy.com/tierlist/items) and [augments](https://tftacademy.com/tierlist/augments) | Could not read: pages are a JavaScript app and the server sends only an empty shell |
| Stable links | Page URLs per topic; no per-comp URLs seen | Per-comp URLs, 37 on the comps page, such as [set-19-chordekaiser](https://tftacademy.com/tierlist/comps/set-19-chordekaiser) | `/comps`, `/early-comps`, `/augments`, `/tier-lists` listed in the sitemap |
| Positioning | Not checked per comp | Comp pages have a "Positioning Example" section | Not checked |
| Win rate | Not seen | No win rate or average placement found in the page source | Not read |
| Terms | [Forbids scraping, extracting, displaying or publishing its data without prior written consent](https://bunnymuffins.lol/terms-and-conditions/) | [Terms of use](https://tftacademy.com/policies/terms-of-use) have no scraping or reuse clause, only a lawful-use clause | Not found |
| robots.txt | [Allows general crawling, blocks AI crawlers](https://bunnymuffins.lol/robots.txt) | [Allows crawling](https://tftacademy.com/robots.txt) | [Allows all](https://www.metatft.com/robots.txt) |

Reading: robots.txt is not a licence. Silence in TFT Academy's terms does not grant reuse either; copying its tiers needs permission, and linking is safe. BunnyMuffins' ban means its tiers and opener text must not be copied or fetched by the site. The maintainer's own hand-set tiers plus outbound links is the supported plan.

## Could not verify

- MetaTFT terms of service, its win-rate and tier layout, and whether it has any approved data access. The site renders in JavaScript; I did not call its data endpoints because they are undocumented.
- Win rates on any of the three sites (not visible without scripts or a login).
- Whether CommunityDragon will publish Set 19 TFT data, and when.
- Whether `DA_Artifact*` and `_HeroAugment` id patterns are stable across patches.
- What Tibbers' cost-3 entry represents.
- Whether Riot's registration audit applies to a site that uses no Riot API and only static data downloaded from Data Dragon. Ask Riot via the Developer Portal.
- I read the pages through a text-extraction tool for the Riot policy quotes; the exact wording is paraphrased where quotation is not shown.
