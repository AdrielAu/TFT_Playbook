# TypeScript everywhere, game data fetched only at refresh

The public site must run in the browser with no server, so it is TypeScript. We write the editor's local server, the patch refresh and the publish checks in TypeScript too. That leaves one schema and one set of publish checks, shared by the editor, the CI build and the site. Data Dragon and the League wiki are fetched only when the maintainer runs a refresh in the editor. The results are committed as a per-set game-data snapshot, and CI builds from the committed files alone. The same commit therefore always builds the same site, even if the wiki changes or is down.

## Considered Options

- **Python for the tooling (server, refresh, checks) and TypeScript for the pages.** Python reads well and can run the wiki's Lua with `lupa`. We rejected it because the data schema would exist twice, the two copies could drift apart, and CI would need two toolchains.
- **Python in the browser (Pyodide).** We rejected it because every phone visit would download several megabytes.
- **Fetching game data during the CI build.** We rejected it because builds would no longer be reproducible, and a wiki edit could break a deploy.

## Consequences

The wiki's data modules are raw Lua. The refresh runs them in a sandboxed `wasmoon`, with no file or network access, and checks the output against the schema.
