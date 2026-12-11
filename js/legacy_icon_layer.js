/*
 * LegacyScape 667 map icons, shared by the atlas and the MediaWiki maps.
 *
 * Icons (banks, shops, altars...) are drawn into their own transparent canvas
 * tiles laid over the icon-free terrain tiles, the way the OSRS wiki map has them
 * in its tiles. During a zoom they stretch smoothly with the terrain, and the new
 * zoom's tiles then fade in, so icons never pop in or jump size on their own.
 *
 * Size per zoom matches the OSRS wiki map: real sprite size at 100% and 200%
 * (zoom 8-9), 2x at 400% and 4x at 800%, drawn with whole-pixel scaling so they
 * stay sharp.
 *
 * Data: window.Legacy667MapIcons from js/legacy_map_icons.js (generated from the 667
 * cache by Void's MapIconExporter). Sprites: <spriteBase><spriteId>.png.
 */
(function (global) {
    'use strict';

    // Icons are hidden when zoomed far out, where they would cover the whole map.
    var DEFAULT_MIN_ZOOM = 7;
    // Icons are bucketed by 32x32 game-tile cells so each canvas tile only looks
    // at the icons near it.
    var CELL = 32;
    var TILE_SIZE = 256;

    global.createLegacy667IconLayer = function (L, settings) {
        var data = settings.data || global.Legacy667MapIcons;
        var minZoom = settings.minZoom == null ? DEFAULT_MIN_ZOOM : settings.minZoom;
        var scaleFor = settings.scaleFor || function (zoom) {
            return zoom <= 9 ? 1 : Math.pow(2, Math.round(zoom) - 9);
        };
        var cells = [{}, {}, {}, {}];
        var sprites = {};
        var maxSize = 15;

        if (data && Array.isArray(data.icons)) {
            data.icons.forEach(function (icon) {
                var type = data.types[icon[3]];
                var plane = cells[icon[2]];
                if (!type || !plane) return;
                maxSize = Math.max(maxSize, type.w || 15, type.h || 15);
                var key = Math.floor(icon[0] / CELL) + ',' + Math.floor(icon[1] / CELL);
                (plane[key] = plane[key] || []).push(icon);
            });
            // Lower icons are drawn last so they overlap the ones above, as in game.
            cells.forEach(function (plane) {
                Object.keys(plane).forEach(function (key) {
                    plane[key].sort(function (a, b) { return b[1] - a[1] || a[0] - b[0]; });
                });
            });
        }

        function sprite(typeId) {
            if (sprites[typeId]) return sprites[typeId];
            var type = data.types[typeId];
            var image = new Image();
            sprites[typeId] = new Promise(function (resolve) {
                image.onload = function () { resolve(image); };
                image.onerror = function () { resolve(null); };
            });
            image.src = settings.spriteBase + type.sprite + '.png';
            return sprites[typeId];
        }

        function iconsNear(plane, x0, y0, x1, y1) {
            var found = [];
            var list = cells[plane] || {};
            for (var cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
                for (var cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) {
                    var cell = list[cx + ',' + cy];
                    if (!cell) continue;
                    for (var i = 0; i < cell.length; i++) {
                        var icon = cell[i];
                        if (icon[0] >= x0 && icon[0] <= x1 && icon[1] >= y0 && icon[1] <= y1) found.push(icon);
                    }
                }
            }
            return found.sort(function (a, b) { return b[1] - a[1] || a[0] - b[0]; });
        }

        var IconLayer = L.GridLayer.extend({
            options: {
                tileSize: TILE_SIZE,
                zIndex: 50,
                minZoom: minZoom,
                updateWhenZooming: false,
                className: 'ls667-map-icons'
            },
            refresh: function () {
                if (this._map) this.redraw();
            },
            createTile: function (coords, done) {
                var canvas = L.DomUtil.create('canvas', 'leaflet-tile');
                canvas.width = canvas.height = TILE_SIZE;
                canvas.style.imageRendering = 'pixelated';
                var map = this._map;
                if (!data || !map) {
                    setTimeout(function () { done(null, canvas); }, 0);
                    return canvas;
                }
                var z = coords.z;
                var scale = scaleFor(z);
                var origin = coords.scaleBy(L.point(TILE_SIZE, TILE_SIZE));
                // Game tiles covered by this canvas tile, padded by half the
                // largest icon so icons crossing the tile edge are drawn on both.
                var nw = map.unproject(origin, z);
                var se = map.unproject(origin.add([TILE_SIZE, TILE_SIZE]), z);
                var perTile = Math.abs(map.project(L.latLng(0, 4), z).x - map.project(L.latLng(0, 0), z).x);
                var pad = Math.ceil(maxSize * scale / 2 / perTile) + 1;
                var x0 = Math.floor(Math.min(nw.lng, se.lng) / 4) - pad;
                var x1 = Math.ceil(Math.max(nw.lng, se.lng) / 4) + pad;
                var y0 = Math.floor(Math.min(nw.lat, se.lat) / 4 + 64) - pad;
                var y1 = Math.ceil(Math.max(nw.lat, se.lat) / 4 + 64) + pad;
                var icons = iconsNear(settings.getPlane(), x0, y0, x1, y1);
                var needed = {};
                icons.forEach(function (icon) { needed[icon[3]] = sprite(icon[3]); });
                var ids = Object.keys(needed);
                Promise.all(ids.map(function (id) { return needed[id]; })).then(function (images) {
                    var loaded = {};
                    ids.forEach(function (id, i) { loaded[id] = images[i]; });
                    var ctx = canvas.getContext('2d');
                    ctx.imageSmoothingEnabled = false;
                    icons.forEach(function (icon) {
                        var image = loaded[icon[3]];
                        if (!image) return;
                        var type = data.types[icon[3]];
                        var w = (type.w || image.width) * scale;
                        var h = (type.h || image.height) * scale;
                        // Centre of the game tile, as for the wiki's pins.
                        var p = map.project(L.latLng((icon[1] + 0.5 - 64) * 4, (icon[0] + 0.5) * 4), z).subtract(origin);
                        ctx.drawImage(image, Math.round(p.x - w / 2), Math.round(p.y - h / 2), w, h);
                    });
                    done(null, canvas);
                });
                return canvas;
            }
        });
        return new IconLayer();
    };
})(window);
