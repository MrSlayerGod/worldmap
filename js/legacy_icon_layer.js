/*
 * LegacyScape 667 map icons, shared by the atlas and the MediaWiki maps.
 *
 * Icons (banks, shops, altars...) are drawn as separate fixed-size markers on top
 * of icon-free terrain tiles, the way the OSRS wiki map does. They stay sharp and the
 * same size at every zoom instead of being stretched with the tiles.
 *
 * Data: window.Legacy667MapIcons from js/legacy_map_icons.js (generated from the 667
 * cache by Void's MapIconExporter). Sprites: <spriteBase><spriteId>.png.
 */
(function (global) {
    'use strict';

    // Icons are hidden when zoomed far out, where they would cover the whole map.
    var DEFAULT_MIN_ZOOM = 7;

    global.createLegacy667IconLayer = function (L, settings) {
        var data = settings.data || global.Legacy667MapIcons;
        var minZoom = settings.minZoom == null ? DEFAULT_MIN_ZOOM : settings.minZoom;
        // Icon size per zoom, as on the OSRS wiki map: real sprite size at
        // 100% and 200% (zoom 8-9), then 2x at 400% and 4x at 800%, drawn
        // with whole-pixel scaling so they stay sharp.
        var scaleFor = settings.scaleFor || function (zoom) {
            return zoom <= 9 ? 1 : Math.pow(2, Math.round(zoom) - 9);
        };
        var iconCache = {};
        var byPlane = [[], [], [], []];

        if (data && Array.isArray(data.icons)) {
            data.icons.forEach(function (icon) {
                var type = data.types[icon[3]];
                if (type && byPlane[icon[2]]) byPlane[icon[2]].push(icon);
            });
        }

        function iconFor(typeId, scale) {
            var key = typeId + '@' + scale;
            if (iconCache[key]) return iconCache[key];
            var type = data.types[typeId];
            var w = (type.w || 15) * scale, h = (type.h || 15) * scale;
            iconCache[key] = L.icon({
                iconUrl: settings.spriteBase + type.sprite + '.png',
                iconSize: [w, h],
                iconAnchor: [Math.round(w / 2), Math.round(h / 2)],
                className: 'ls667-map-icon'
            });
            return iconCache[key];
        }

        var IconLayer = L.Layer.extend({
            onAdd: function (map) {
                this._map = map;
                this._group = L.layerGroup().addTo(map);
                this._shown = {};
                map.on('moveend zoomend', this._update, this);
                this._update();
            },
            onRemove: function (map) {
                map.off('moveend zoomend', this._update, this);
                map.removeLayer(this._group);
                this._group = null;
            },
            refresh: function () {
                if (!this._group) return;
                this._group.clearLayers();
                this._shown = {};
                this._update();
            },
            _update: function () {
                var map = this._map;
                if (!map || !this._group) return;
                var zoom = map.getZoom();
                var plane = settings.getPlane();
                var scale = scaleFor(zoom);
                if (zoom < minZoom || !data) {
                    this._group.clearLayers();
                    this._shown = {};
                    return;
                }
                if (this._plane !== plane || this._scale !== scale) {
                    this._group.clearLayers();
                    this._shown = {};
                    this._plane = plane;
                    this._scale = scale;
                }
                // Only keep icons near the view: the full world has thousands.
                var view = map.getBounds().pad(0.25);
                var keep = {};
                var list = byPlane[plane] || [];
                for (var i = 0; i < list.length; i++) {
                    var icon = list[i];
                    var latLng = L.latLng((icon[1] + 0.5 - 64) * 4, (icon[0] + 0.5) * 4);
                    if (!view.contains(latLng)) continue;
                    var key = icon[0] + ',' + icon[1];
                    keep[key] = true;
                    if (this._shown[key]) continue;
                    var type = data.types[icon[3]];
                    var marker = L.marker(latLng, {
                        icon: iconFor(icon[3], scale),
                        interactive: !!type.name,
                        keyboard: false,
                        alt: '',
                        zIndexOffset: -1000
                    });
                    if (type.name) marker.bindTooltip(type.name, {direction: 'top', className: 'ls667-icon-tip'});
                    this._shown[key] = marker;
                    this._group.addLayer(marker);
                }
                for (var shownKey in this._shown) {
                    if (!keep[shownKey]) {
                        this._group.removeLayer(this._shown[shownKey]);
                        delete this._shown[shownKey];
                    }
                }
            }
        });
        return new IconLayer();
    };
})(window);
