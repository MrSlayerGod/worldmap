# Wiki installation — 667 integration v3 (sharp map icons)

The atlas and this package use the owner's 667 cache, rendered with facility icons enabled.
The old final-667 export had map.icons=false. The corrected export is
D:/void-634/images/final-667-with-icons. Icons are baked into the PNG tiles.
There are 6,188 native tiles at zooms 4-8 and 504 labels; zooms 9-11 enlarge native tiles.

## v7 changes (December 2026)

- Map icons are drawn into a transparent canvas tile layer, so they stretch
  smoothly with the map while zooming instead of popping to the new size.
- Common.js loads from the `map-wiki-667-v7` tag.

## v6 changes (December 2026)

- Map icons grow like the OSRS wiki map: real size at 100% and 200%,
  2x at 400%, 4x at 800% (sharp, whole-pixel scaling).
- Common.js loads from the `map-wiki-667-v7` tag.

## v5 changes (December 2026)

- Map colours match the OSRS wiki map: tiles re-coloured by
  scripts/adjust_tile_colours.py, tiles drawn without Leaflet's plus-lighter
  blending on a black background, and pins use the OSRS pin colours.
- Common.js loads from the `map-wiki-667-v7` tag.

## v4 changes (December 2026)

- "Show map" works like the OSRS wiki: it opens the full-screen map directly
  (address gets #mapFullscreen, so Back closes it, as do Escape and Close) and
  zooms out to fit every pin of that location. No inline map is left behind.

- Zoom matches the OSRS map: 100% (zoom 8, native tiles) up to 800% (zoom 11),
  with an OSRS-style percentage between the + and - buttons. Map icons stay at
  their real sprite size at every zoom.
- The "Loading map…" and "taking longer than usual / Retry" messages were removed
  from wiki maps; failed tiles are still retried automatically.
- Common.js now loads from the `map-wiki-667-v7` tag.

## v3 changes (December 2026)

- Map tiles no longer have icons painted in. Icons are separate markers
  (`js/legacy_icon_layer.js` + `js/legacy_map_icons.js`, sprites in
  `resources/map-icons/`), drawn at their real 2011 size, doubled at zoom 10+,
  hidden below zoom 7. They no longer blur or balloon when you zoom in.
- Wiki maps stay centred on their pins when opened full screen or closed again
  (the old resize kept the top-left corner, which pushed pins off to the side).
  Pins and dots now sit on the centre of their game tile.
- Common.js now loads from the `map-wiki-667-v7` tag. That tag must exist on
  GitHub (push, then `git tag map-wiki-667-v7 && git push origin map-wiki-667-v7`)
  before Common.js is replaced on the wiki, or maps will not load.
- `Common-templates-2011.css`: 2011 styling for Template:Tabber (TabberNeue),
  Template:Synced switch (also stops every version flashing before the gadget runs),
  Template:Mapkey and Template:Tile markers box/button. Switch infobox buttons were
  already styled by the wiki's 2011 theme. Append it to MediaWiki:Common.css.

To update an existing v2 install: replace MediaWiki:Common.js with Common.js,
then append the new icon rules at the end of Common-map.css and all of
Common-templates-2011.css to MediaWiki:Common.css. Lua modules and templates are
unchanged from v2.

## Install in this order

1. Upload the PNGs from assets/ on Special:Upload using the exact filenames.
2. Create [[Bucket:Map]] with `Bucket_Map.json` (Bucket schema: `features`, `options`, `is_historic`).
3. Replace Module:Map with Module_Map.lua.
4. Replace Template:Map with Template_Map.wikitext.
5. Replace Module:LocLine with Module_LocLine.lua.
6. Replace Module:Infobox Scenery with Module_Infobox_Scenery.lua.
7. Replace MediaWiki:Common.js with Common.js. It preserves the existing quest checklist, charge switcher, WikiSync loader, equipment buttons and 2011 theme toggle, and adds proper version switching.
8. Append Common-map.css and Common-templates-2011.css to MediaWiki:Common.css. Do not replace the full stylesheet.
9. Replace Pottery wheel with Pottery_wheel.wikitext, then hard refresh and purge its cache if needed.
10. Optional map extras: Module_Map_polygon.lua + Template_Map_polygon.wikitext, Module_Mapkey.lua + Template_Mapkey.wikitext, and Module_Tile_markers_button.lua + Template_Tile_markers_box.wikitext / Template_Tile_markers_button.wikitext.

Interface-administrator rights are required for the protected JavaScript/CSS pages.
GitHub Pages deployment does not perform these wiki edits; run the steps above
from an administrator account.

## Behavior

Location rows show compact Show map buttons. They create a Leaflet map only when
opened, then open it full screen the way the OSRS wiki does; Close or Escape returns
to the page and leaves the inline map available. Maps retain all pins and an Open in
atlas link, and can be closed, reopened, and resized. Pins use the OSRS 26x42 teardrop
at a constant screen size. Known unexported regions are transparent; failed downloads are retried
and expose a Retry action after persistent failure. Unsupported mapIDs display a
message rather than the wrong surface map. Only mapID=0 is exported.

The atlas loads its own tiles first. Wiki maps use the Miraheze-permitted jsDelivr
host. Support scripts and corrected tiles are pinned to the map-wiki-667-v2 tag.
No iframe or GitHub Pages CSP exception is required. The obsolete wiki-map.html
viewer remains compatible but is not used by the wiki integration.

Advanced data is opt-in on scenery infoboxes: advanced=yes shows the original
object IDs/cache link. Ordinary articles end at Examine, matching the supplied
OSRS layout. Existing version tabs now switch actual infobox field contents.

The products table uses standard shaping XP: pot 6.3 (level 1), pie dish 15 (7),
bowl 18 (8), plant pot 20 (19), pot lid 20 (25). These values also occur in the
supplied local Void pottery configuration. Unfired cups were added to OSRS in June 2023 (https://oldschool.runescape.wiki/w/Unfired_cup) and were not present there,
so they are not asserted to be supported by this 667 server. Firing XP is separate.
The six pre-667 location rows preserve the coordinates previously on the wiki;
custom server spawn differences require the server's object-spawn records.
Modern OSRS-only areas and object IDs were removed from this 667 article draft.

The pottery item icons were rendered from the user's desktop 667 cache. The wheel
illustration is the existing desktop image supplied by the user; it is not the
modern OSRS Darkmeyer model. The wiki must receive these uploads to fix missing files.

## Provenance and limits

Module_Map.lua and Module_LocLine.lua adapt the existing wiki's OSRS-derived Lua,
not a claim of full OSRS extension parity. The source pages are
https://legacyscape667.miraheze.org/wiki/Module:Map and Module:LocLine, with the
OSRS originals at https://oldschool.runescape.wiki/w/Module:Map and
https://oldschool.runescape.wiki/w/Template:Map. Preserve their attribution and
applicable wiki licensing when publishing.

Bucket is installed on this wiki (namespace 9592, `editbucket` right), so
Module:Map accepts `bucket=yes|hist|both` and `fromBucket=Page name` and stores
features in [[Bucket:Map]]. The loader only errors when the Bucket extension
itself is unavailable. Kartographer is not required.

Map polygon (`Module_Map_polygon.lua`) is coordinate-based and intentionally
does not read OSRS music-track Bucket rows. Mapkey (`Module_Mapkey.lua`) uses
core `mw.html` only. Tile markers (`Module_Tile_markers_button.lua`) renders
RuneLite tile-marker JSON as a preview; it does not copy markers into the client.

QA: Node tile-layer tests cover failed primary/fallback, retries, known-empty
coverage and stale-view cancellation. Lua tests exercise real parser calls for
multiple pins, legacy x/y and zooms, marker=no, and several feature shapes.
The browser preview in tests/wiki-preview.html verifies lazy maps and item images;
it is a test harness, not an automatically published wiki article.