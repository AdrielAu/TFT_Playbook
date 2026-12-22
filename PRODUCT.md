# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Player (primary):** a Teamfight Tactics player mid-game, usually the maintainer or a few friends, with the site open on a second screen or a phone between rounds. They hold a few cheap units and maybe an item, emblem, augment, hero augment or artifact, and need to know which early board to play and which late-game comps it can grow into.
- **Maintainer:** one person who holds the playbook knowledge and enters it through a local, keyboard-first editor, then refreshes game data and publishes each patch.

## Product Purpose

TFT Playbook publishes one maintainer's hand-drawn routes from starting conditions through openers and transitions to late-game comps. It answers "I have a Rageblade and a Vayne, where can I go from here?" Success, for now, is that the maintainer and a few friends actually reach for it during games; wide reach doesn't matter.

## Positioning

Tier-list sites show finished comps. TFT Playbook shows the routes between boards, drawn by hand, and lights up the route from what the player already holds. It shows only what the maintainer entered; no links are worked out automatically.

## Operating Context

- Public site: read-only, static, on GitHub Pages; used on a second screen or a phone mid-game, so it has to load fast and read at a glance.
- Editor: runs only on the maintainer's computer; keyboard-first; also runs the patch refresh (Data Dragon and the League of Legends Wiki) and publishes by committing and pushing data files.
- Patch rhythm: the data goes stale every patch; renames update by id, and flags show what needs fixing.

## Capabilities and Constraints

- Four columns: Starting conditions, Openers, Transitions, Late-game comps. Tiers S to C on openers and comps only.
- Nothing connects to the game; no Riot API; no accounts or logins; nothing saved or shared.
- Game data and icons come from Data Dragon (icons from its CDN, never copied into the repo); unit traits and item recipes from the League of Legends Wiki under CC BY-SA 3.0.
- Terms follow `GLOSSARY.md`.

## Brand Commitments

- Name: **TFT Playbook**.
- Voice: gamer tone. TFT community slang is welcome (rolldown, cap, highroll, slam), with a bit of personality, while staying short and scannable.
- Unofficial fan project: the footer carries Riot's legal notice and the wiki credit.

## Evidence on Hand

- No testimonials, usage numbers or press. Don't invent any.
- Behaviour references: the `prototype/flowchart-picker` and `prototype/editor` branches (never merged).

## Product Principles

1. Routes over rankings: the links between boards are the product.
2. Glanceable mid-game: a player should find their route in the seconds between rounds.
3. Dim, never hide: tracing a route keeps the whole chart in view.
4. The maintainer's word only: the site shows what was entered, nothing inferred.
5. Fast to keep current: every patch should take minutes, not an evening.

## Accessibility & Inclusion

WCAG 2.2 AA baseline: contrast, full keyboard use, and screen-reader labels for icons.
