# RSPS 667 tile export (terrain only, icons drawn separately)

Source: C:/Users/MrSlayerGod/OneDrive/Desktop/cache/
Renderer output: D:/void-634/images/final-667/ (map.cache.revision=667, map.icons=false).

6,180 native 256x256 PNG tiles, planes 0-3, zoom levels 4-8. Consumers should set
maxNativeZoom: 8 and may display zooms through 11 by nearest-neighbour enlargement
(`image-rendering: pixelated`).

Facility icons (banks, shops, altars...) are NOT baked into these tiles any more.
They are drawn as fixed-size markers by js/legacy_icon_layer.js from
js/legacy_map_icons.js and resources/map-icons/, so they stay sharp at every zoom
instead of being stretched with the terrain. Regenerate the icon data with Void's
MapIconExporter (`gradlew -I tools/map-icons.init.gradle :tools:exportMapIcons`)
followed by `node scripts/build_map_icons.cjs`.

Colours were deepened to match the OSRS wiki map with
`python scripts/adjust_tile_colours.py tiles/legacy667` (brightness curve
0.715 -> 0.9, colour x1.5; see the script). Run it once on every fresh export.

The atlas manifest marks unexported tiles as transparent rather than failed
downloads. Cache binaries and keys are excluded.
