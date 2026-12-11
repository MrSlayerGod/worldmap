/**
 * LegacyScape 667 Wiki — Common.js
 * Map v4: direct Leaflet rendering (OSRS Module:Map + legacy .rs-map).
 * This is a complete Common.js replacement for the code supplied in this chat:
 * it keeps the infobox charge switcher and quest checklist.
 * The wiki renders inline; the viewer URL data attribute is intentionally ignored.
 * Fixes old v2 "Unexpected map viewer URL" when the repo moved to /worldmap/.
 */
(function () {
    'use strict';

    // LegacyScape 667 World Atlas is now published at /worldmap/.
    // Embed maps directly with Leaflet: no iframe, frame-src CSP or postMessage.
    var ATLAS_BASE = 'https://mrslayergod.github.io/worldmap/';
    window.LegacyScapeWikiMapVersion = 'v15-667-osrs-icon-zoom';
    // The wiki CSP allows both jsDelivr edges for scripts but only the
    // cdn.jsdelivr.net edge for images, so tiles stay on that one host and
    // retry there. GitHub Pages is blocked by the CSP and is not used.
    var SUPPORT_BASES = [
        'https://cdn.jsdelivr.net/gh/MrSlayerGod/worldmap@map-wiki-667-v6/js/',
        'https://fastly.jsdelivr.net/gh/MrSlayerGod/worldmap@map-wiki-667-v6/js/'
    ];
    var TILE_BASES = [
        'https://cdn.jsdelivr.net/gh/MrSlayerGod/worldmap@map-wiki-667-v6/tiles/legacy667/'
    ];
    // Facility icon sprites, drawn as crisp markers over the icon-free tiles.
    var ICON_BASE = 'https://cdn.jsdelivr.net/gh/MrSlayerGod/worldmap@map-wiki-667-v6/resources/map-icons/';
    // Like the OSRS map: 100% (zoom 8, native tiles) up to 800% (zoom 11).
    var MAX_ZOOM = 11;
    var supportLoading = false;
    var toggleCount = 0;
    var initializedLeaflet = false;
    var leafletLoading = false;
    var leafletCssRequested = false;
    var pendingLegacyMaps = [];
    var pendingModernMaps = [];
    var mapInstances = new WeakMap();
    var fullscreenFrame = null;
    var fullscreenHolder = null;
    var fullscreenHome = null;
    var fullscreenReturnFocus = null;
    var mapQueue = [];
    var mapQueueTimer = null;
    var MAP_QUEUE_DELAY = 180;
    var preconnected = false;

    function num(value, fallback, min, max) {
        var n = Number(value);
        return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
    }
    function preconnect() {
        if (preconnected) return;
        preconnected = true;
        ['https://cdn.jsdelivr.net', 'https://fastly.jsdelivr.net'].forEach(function (host) {
            var link = document.createElement('link');
            link.rel = 'preconnect';
            link.href = host;
            link.crossOrigin = 'anonymous';
            document.head.appendChild(link);
        });
    }
    // Load a support script from jsDelivr, then fall back to its other edge.
    function loadSupport(name, done) {
        var index = 0;
        function attempt() {
            if (index >= SUPPORT_BASES.length) { done(false); return; }
            var script = document.createElement('script');
            script.src = SUPPORT_BASES[index++] + name;
            script.onload = function () { done(true); };
            script.onerror = function () {
                script.onerror = null;
                if (script.parentNode) script.parentNode.removeChild(script);
                attempt();
            };
            document.head.appendChild(script);
        }
        attempt();
    }
    function loadFirstScript(urls, done) {
        var index = 0;
        function attempt() {
            if (index >= urls.length) { done(false); return; }
            var script = document.createElement('script');
            script.src = urls[index++];
            script.onload = function () { done(true); };
            script.onerror = function () {
                script.onerror = null;
                if (script.parentNode) script.parentNode.removeChild(script);
                attempt();
            };
            document.head.appendChild(script);
        }
        attempt();
    }
    function loadFirstStylesheet(urls) {
        var index = 0;
        function attempt() {
            if (index >= urls.length) return;
            var link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = urls[index++];
            link.onerror = function () {
                link.onerror = null;
                if (link.parentNode) link.parentNode.removeChild(link);
                attempt();
            };
            document.head.appendChild(link);
        }
        attempt();
    }
    // Render one map at a time. Opening several maps in the same tick used
    // to start 30-60 tile downloads at once, which made the CDN stall.
    function queueMap(frame, legacy) {
        if (!frame) return;
        var attr = legacy ? 'data-ls-legacy-queued' : 'data-ls-map-queued';
        if (frame.getAttribute(attr) === '1') return;
        frame.setAttribute(attr, '1');
        mapQueue.push({frame: frame, legacy: !!legacy});
        if (mapQueueTimer === null) {
            mapQueueTimer = window.setTimeout(processMapQueue, 0);
        }
    }
    function processMapQueue() {
        mapQueueTimer = null;
        var job = mapQueue.shift();
        if (!job) return;
        if (job.legacy) makeLegacyMap(job.frame);
        else renderOsrsMap(job.frame);
        if (mapQueue.length) {
            mapQueueTimer = window.setTimeout(processMapQueue, MAP_QUEUE_DELAY);
        }
    }
    function requestMap(frame, legacy) {
        if (legacy) loadLegacyLeaflet([frame], []);
        else loadLegacyLeaflet([], [frame]);
    }
    var mapObserver = (typeof IntersectionObserver !== 'undefined') ? new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            mapObserver.unobserve(entry.target);
            if (entry.target.classList.contains('ls-osrs-map-frame')) requestMap(entry.target, false);
            else if (entry.target.classList.contains('rs-map')) requestMap(entry.target, true);
        });
    }, {rootMargin: '300px 0px'}) : null;
    function observeMap(frame, legacy) {
        if (!frame || frame.getAttribute('data-ls-map-observed') === '1') return;
        frame.setAttribute('data-ls-map-observed', '1');
        if (mapObserver) mapObserver.observe(frame);
        else requestMap(frame, legacy);
    }
    function gameCoords(x, y) {
        return L.latLng((y - 64) * 4, x * 4);
    }
    function featurePoint(xy, centre) {
        if (!Array.isArray(xy) || xy.length < 2) return null;
        var x = Number(xy[0]), y = Number(xy[1]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
        // Pins and dots mark a game tile, so sit on its centre (as on the OSRS wiki).
        return centre ? gameCoords(x + 0.5, y + 0.5) : gameCoords(x, y);
    }
    // After the map box changes size (full screen, collapsible sections), keep the
    // same spot in the middle. invalidateSize with pan:false pins the top-left corner
    // instead, which pushed the location pins off to the side of a full-screen map.
    function resizeKeepCentre(map) {
        var centre = map.getCenter();
        map.invalidateSize({animate: false, pan: false});
        map.setView(centre, map.getZoom(), {animate: false});
    }
    // OSRS-style zoom readout between + and -: 100% is the native tile scale.
    function addZoomPercent(map) {
        var control = map.zoomControl && map.zoomControl.getContainer();
        if (!control) return;
        var label = document.createElement('span');
        label.className = 'ls-map-zoom-level';
        label.setAttribute('aria-live', 'polite');
        control.insertBefore(label, control.lastChild);
        function update() { label.textContent = Math.round(Math.pow(2, map.getZoom() - 8) * 100) + '%'; }
        map.on('zoomend', update);
        update();
    }
    function addMapIcons(map, plane) {
        if (!window.createLegacy667IconLayer || !window.Legacy667MapIcons) return;
        window.createLegacy667IconLayer(L, {
            getPlane: function () { return plane; },
            spriteBase: ICON_BASE
        }).addTo(map);
    }
    function featureLine(points) {
        return (Array.isArray(points) ? points : []).map(featurePoint).filter(Boolean);
    }
    function secureColour(input, fallback) {
        return /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(String(input)) ? String(input) : fallback;
    }
    function featureStyle(props) {
        return {
            color: secureColour(props.stroke, '#e4bd71'),
            weight: num(props['stroke-width'], 2, 0, 14),
            opacity: num(props['stroke-opacity'], 1, 0, 1),
            fillColor: secureColour(props.fill, '#d0a04b'),
            fillOpacity: num(props['fill-opacity'], 0.28, 0, 1)
        };
    }
    function tooltipText(value) {
        if (value === undefined || value === null) return '';
        var safeDoc = new DOMParser().parseFromString(String(value).slice(0, 3000), 'text/html');
        return (safeDoc.body.textContent || '').trim().slice(0, 750);
    }
    function featurePopup(props, xy) {
        var box = document.createElement('div');
        var heading = document.createElement('strong');
        heading.textContent = tooltipText(props.title) || 'LegacyScape map feature';
        box.appendChild(heading);
        if (props.description) {
            var description = document.createElement('p');
            description.textContent = tooltipText(props.description);
            box.appendChild(description);
        }
        if (xy && xy.length >= 2) {
            var coord = document.createElement('small');
            coord.textContent = ' (' + Math.floor(xy[0]) + ', ' + Math.floor(xy[1]) + ')';
            box.appendChild(coord);
        }
        return box;
    }
    function iconColour(name) {
        var key = String(name || '').toLowerCase();
        // Exact fills of the OSRS wiki pins (maps.runescape.wiki pin_*.svg).
        if (key.includes('green')) return '#6bc71f';
        if (key.includes('blue')) return '#1978d2';
        if (key.includes('yellow')) return '#ffc719';
        if (key.includes('cyan')) return '#4ef3f3';
        if (key.includes('grey') || key.includes('gray')) return '#a5a5a5';
        if (key.includes('purple')) return '#9b4fe0';
        return '#f54636'; // red, the OSRS default pin
    }
    function pinSvg(colour) {
        // Matches the OSRS wiki pin: white centre dot on a teardrop, 26x42 on screen.
        return '<svg xmlns="http://www.w3.org/2000/svg" width="26" height="42" viewBox="0 0 44 71" aria-hidden="true" focusable="false">'
            + '<path d="M3.3 33a21.6 21.6 0 1 1 37.5 0L22 70.6z" fill="' + colour + '"/>'
            + '<circle cx="22" cy="22.1" r="8.9" fill="#fff"/></svg>';
    }
    function createFeature(feature, activePlane) {
        if (!feature || feature.type !== 'Feature' || !feature.geometry) return null;
        var props = feature.properties || {};
        if (num(props.mapID, 0, -100, 100000) !== 0 || num(props.plane, 0, 0, 3) !== activePlane) return null;
        var geom = feature.geometry;
        var type = geom.type;
        var style = featureStyle(props);
        var layer = null, anchor = null;
        if (type === 'Point') {
            anchor = geom.coordinates;
            var point = featurePoint(anchor, props.shape !== 'Circle' && props.shape !== 'Text');
            if (!point) return null;
            if (props.shape === 'Circle') {
                // Simple CRS circles are expressed in game tiles, not earth metres.
                var radius = num(props.radius, 10, 0, 10000);
                var circlePts = [];
                for (var i = 0; i < 48; i++) {
                    var a = Math.PI * 2 * i / 48;
                    circlePts.push(gameCoords(Number(anchor[0]) + Math.cos(a) * radius,
                                              Number(anchor[1]) + Math.sin(a) * radius));
                }
                layer = L.polygon(circlePts, style);
            } else if (props.shape === 'Dot') {
                layer = L.circleMarker(point, {radius: 5, weight: 1, color: '#fff',
                    fillColor: secureColour(props.fill, '#fff'), fillOpacity: 1});
            } else if (props.shape === 'Text') {
                var textIcon = L.divIcon({className: 'ls-map-label-icon',
                    html: '<span class="ls-map-text-label"></span>', iconSize: [0, 0]});
                layer = L.marker(point, {icon: textIcon});
                var displayLabel = tooltipText(props.label).slice(0, 120);
                layer.on('add', function () {
                    var node = this.getElement();
                    if (node) { var label = node.querySelector('.ls-map-text-label');
                        if (label) label.textContent = displayLabel; }
                });
            } else {
                // Same teardrop pin the OSRS wiki uses (26x42, tip on the point).
                var pin = L.divIcon({className: 'ls-map-pin-icon',
                    html: pinSvg(iconColour(props.icon)),
                    iconSize: [26, 42], iconAnchor: [13, 42], popupAnchor: [0, -36]});
                layer = L.marker(point, {icon: pin});
            }
        } else if (type === 'LineString') {
            var line = featureLine(geom.coordinates);
            if (line.length < 2) return null;
            layer = L.polyline(line, style);
            anchor = geom.coordinates[0];
        } else if (type === 'Polygon') {
            var rings = (geom.coordinates || []).map(featureLine).filter(function (r) {return r.length >= 3;});
            if (!rings.length) return null;
            layer = L.polygon(rings, style);
            anchor = geom.coordinates[0][0];
        } else if (type === 'MultiPolygon') {
            var polygons = (geom.coordinates || []).map(function (p) {
                return (p || []).map(featureLine).filter(function (r) {return r.length >= 3;});
            }).filter(function (p) {return p.length;});
            if (!polygons.length) return null;
            layer = L.polygon(polygons, style);
            anchor = geom.coordinates[0][0][0];
        }
        if (layer && (props.title || props.description)) layer.bindPopup(featurePopup(props, anchor));
        return layer;
    }
    var FULLSCREEN_HASH = '#mapFullscreen';
    function closeFullscreen(fromHistory) {
        if (!fullscreenFrame || !fullscreenHolder) return;
        if (fromHistory !== true && window.location.hash === FULLSCREEN_HASH) {
            // Undo our history entry; the popstate handler then closes the map.
            window.history.back();
            return;
        }
        var frame = fullscreenFrame;
        var holder = fullscreenHolder;
        var home = fullscreenHome;
        // The map container lives inside the overlay now, so look there.
        var target = holder.querySelector('.ls-osrs-map-placeholder');
        fullscreenFrame = null;
        fullscreenHolder = null;
        fullscreenHome = null;
        if (target && home && home.parent) {
            target.style.height = home.height;
            target.classList.remove('ls-map-fs-target');
            if (home.next && home.next.parentNode === home.parent) home.parent.insertBefore(target, home.next);
            else home.parent.appendChild(target);
        }
        if (holder.parentNode) holder.parentNode.removeChild(holder);
        document.documentElement.classList.remove('ls-map-fs-open');
        var map = mapInstances.get(frame);
        if (map) {
            var button = map._lsFullscreenButton;
            if (button) {
                button.classList.remove('ls-map-fs-active');
                button.title = 'Full screen map';
                button.setAttribute('aria-label', 'Open map full screen');
            }
            window.setTimeout(function () { resizeKeepCentre(map); }, 0);
            window.setTimeout(function () { resizeKeepCentre(map); }, 160);
        }
        if (fullscreenReturnFocus && fullscreenReturnFocus.focus) {
            try { fullscreenReturnFocus.focus(); } catch (err) {}
        }
        fullscreenReturnFocus = null;
    }
    function openFullscreen(frame) {
        if (!frame) return;
        if (fullscreenFrame === frame) return;
        if (fullscreenFrame) closeFullscreen(true);
        var map = mapInstances.get(frame);
        var target = frame.querySelector('.ls-osrs-map-placeholder');
        if (!map || !target) return;
        var holder = document.createElement('div');
        holder.className = 'ls-map-fullscreen';
        holder.setAttribute('role', 'dialog');
        holder.setAttribute('aria-modal', 'true');
        holder.setAttribute('aria-label', 'Full screen map');
        var head = document.createElement('div');
        head.className = 'ls-map-fs-head';
        var title = document.createElement('span');
        title.className = 'ls-map-fs-title';
        var pageTitle = (typeof mw !== 'undefined' && mw.config && mw.config.get) ? mw.config.get('wgTitle') : '';
        title.textContent = frame.getAttribute('data-ls-map-caption') || pageTitle || 'Map';
        var coords = document.createElement('span');
        coords.className = 'ls-map-fs-coords';
        var x = frame.getAttribute('data-ls-map-x');
        var y = frame.getAttribute('data-ls-map-y');
        var plane = frame.getAttribute('data-ls-map-plane');
        coords.textContent = x && y ? (x + ', ' + y + (plane ? ' · plane ' + plane : '')) : '';
        var actions = document.createElement('span');
        actions.className = 'ls-map-fs-actions';
        var atlas = frame.querySelector('.ls-osrs-map-footer a');
        if (atlas && atlas.href) {
            var link = document.createElement('a');
            link.className = 'ls-map-fs-atlas';
            link.href = atlas.href;
            link.textContent = 'Open in atlas';
            actions.appendChild(link);
        }
        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'ls-map-fs-close';
        close.innerHTML = '<span aria-hidden="true">\u2715</span> Close';
        close.addEventListener('click', function () { closeFullscreen(); });
        actions.appendChild(close);
        head.appendChild(title);
        head.appendChild(coords);
        head.appendChild(actions);
        var body = document.createElement('div');
        body.className = 'ls-map-fs-body';
        holder.appendChild(head);
        holder.appendChild(body);
        if (window.location.hash !== FULLSCREEN_HASH && window.history.pushState) {
            window.history.pushState({lsMapFullscreen: true}, '', FULLSCREEN_HASH);
        }
        fullscreenReturnFocus = document.activeElement;
        fullscreenHome = {parent: target.parentNode, next: target.nextSibling, height: target.style.height};
        fullscreenFrame = frame;
        fullscreenHolder = holder;
        document.body.appendChild(holder);
        target.style.height = '100%';
        target.classList.add('ls-map-fs-target');
        body.appendChild(target);
        document.documentElement.classList.add('ls-map-fs-open');
        var button = map._lsFullscreenButton;
        if (button) {
            button.classList.add('ls-map-fs-active');
            button.title = 'Exit full screen';
            button.setAttribute('aria-label', 'Exit full screen map');
        }
        close.focus();
        function resize() {
            if (map._lsFitBounds) {
                map.invalidateSize({animate: false, pan: false});
                map.fitBounds(map._lsFitBounds, {padding: [60, 60], maxZoom: 8, animate: false});
            } else {
                resizeKeepCentre(map);
            }
        }
        window.requestAnimationFrame(function () {
            resize();
            window.requestAnimationFrame(resize);
        });
        // Animation frames are paused in background tabs; a timer still runs.
        window.setTimeout(resize, 50);
    }
    window.addEventListener('popstate', function () {
        if (fullscreenFrame && window.location.hash !== FULLSCREEN_HASH) closeFullscreen(true);
    });
    document.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape' || !fullscreenFrame) return;
        event.preventDefault();
        closeFullscreen();
    }, true);
    function renderOsrsMap(frame) {
        if (frame.getAttribute('data-ls-map-ready') === '1') return;
        var target = frame.querySelector('.ls-osrs-map-placeholder');
        if (!target) return;
        var height = num(frame.getAttribute('data-ls-map-height'), 300, 100, 1200);
        var x = num(frame.getAttribute('data-ls-map-x'), 3233, 0, 16000);
        var y = num(frame.getAttribute('data-ls-map-y'), 3222, 0, 16000);
        var floor = num(frame.getAttribute('data-ls-map-plane'), 0, 0, 3);
        if (num(frame.getAttribute('data-ls-map-id'), 0, -100, 100000) !== 0) {
            target.textContent = 'This map ID is not available in the 667 cache export.';
            frame.setAttribute('data-ls-map-ready', '1');
            return;
        }
        var zoom = Math.min(MAX_ZOOM, num(frame.getAttribute('data-ls-map-zoom'), 8, 4, 20));
        var json = frame.getAttribute('data-ls-map-json') || '';
        var collection = {type: 'FeatureCollection', features: []};
        try {
            if (json.length > 120000) throw new Error('Too much map feature data');
            if (json) collection = JSON.parse(json);
            if (collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)
                || collection.features.length > 500) throw new Error('Invalid map features');
        } catch (err) {
            target.textContent = 'Invalid wiki map data: ' + err.message;
            target.classList.add('ls-map-error');
            return;
        }
        try {
            frame.setAttribute('data-ls-map-ready', '1');
            // Also recover from the old iframe loader's configuration-error panel.
            target.classList.remove('ls-map-error');
            target.textContent = '';
            target.style.height = height + 'px';
            setupLegacyCRS();
            var bounds = [[-16384, -32768], [65536, 65536]];
            var map = L.map(target, {crs: L.CRS.LegacyScapeWiki,
                minZoom: 4, maxZoom: MAX_ZOOM, maxBounds: bounds,
                zoomControl: true, zoomSnap: 1, attributionControl: false, preferCanvas: true});
            var tileLayer = window.createLegacy667TileLayer(L, {
                getPlane: function () { return floor; },
                baseUrls: TILE_BASES,
                options: { bounds: bounds, maxZoom: MAX_ZOOM }
            });
            var count = 0;
            var pinBounds = L.latLngBounds([]);
            collection.features.slice(0, 400).forEach(function (feature) {
                var layer = createFeature(feature, floor);
                if (layer) {
                    layer.addTo(map); count++;
                    if (layer.getLatLng) pinBounds.extend(layer.getLatLng());
                    else if (layer.getBounds) pinBounds.extend(layer.getBounds());
                }
            });
            // Two or more spawns: open zoomed out far enough to show them all.
            if (count > 1 && pinBounds.isValid()) map._lsFitBounds = pinBounds;
            map.setView(gameCoords(x + 0.5, y + 0.5), zoom, {animate: false});
            tileLayer.addTo(map);
            addMapIcons(map, floor);
            addZoomPercent(map);
            var fullscreenControl = L.control({position: 'topright'});
            fullscreenControl.onAdd = function () {
                var bar = L.DomUtil.create('div', 'leaflet-bar ls-map-fs-control');
                var btn = L.DomUtil.create('a', 'ls-map-fs-link', bar);
                btn.href = '#';
                btn.title = 'Full screen map';
                btn.setAttribute('role', 'button');
                btn.setAttribute('aria-label', 'Open map full screen');
                btn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
                L.DomEvent.disableClickPropagation(bar);
                L.DomEvent.on(btn, 'click', function (event) {
                    L.DomEvent.preventDefault(event);
                    L.DomEvent.stopPropagation(event);
                    if (fullscreenFrame === frame) closeFullscreen();
                    else openFullscreen(frame);
                });
                map._lsFullscreenButton = btn;
                return bar;
            };
            fullscreenControl.addTo(map);
            window.setTimeout(function () {
                map.invalidateSize({animate: false});
            }, 60);
            // Wiki tables and collapsible sections can resize after initial paint.
            // Debounce, or every layout pixel-change would reset and re-request tiles.
            if (typeof ResizeObserver !== 'undefined') {
                var resizeTimer = null;
                var observer = new ResizeObserver(function () {
                    window.clearTimeout(resizeTimer);
                    resizeTimer = window.setTimeout(function () {
                        resizeKeepCentre(map);
                    }, 140);
                });
                observer.observe(target);
            }
            mapInstances.set(frame, map);
            if (frame.getAttribute('data-ls-map-fs-pending') === '1') {
                frame.removeAttribute('data-ls-map-fs-pending');
                openFullscreen(frame);
            }
        } catch (err) {
            frame.removeAttribute('data-ls-map-ready');
            frame.removeAttribute('data-ls-map-queued');
            frame.removeAttribute('data-ls-map-fs-pending');
            target.textContent = 'Map could not load. Use the full map link below.';
            target.classList.add('ls-map-error');
            console.error('[LegacyScape] OSRS map failed:', err);
        }
    }

    // Backward compatibility for your original LegacyScape Module:Map markup.
    function setupLegacyCRS() {
        if (L.CRS.LegacyScapeWiki) return;
        L.CRS.LegacyScapeWiki = L.extend({}, L.CRS.Simple, {
            offsetZoom: 8,
            scale: function (z) { return Math.pow(2, z - this.offsetZoom); },
            zoom: function (s) { return Math.log(s) / Math.LN2 + this.offsetZoom; }
        });
    }
    function oldCoords(x, y, middle) {
        return L.latLng((y + (middle ? 0.5 : 0) - 64) * 4, (x + (middle ? 0.5 : 0)) * 4);
    }
    function makeLegacyMap(el) {
        if (el.getAttribute('data-loaded') === '1') return;
        var x = num(el.getAttribute('data-x'), 3222, 0, 20000);
        var y = num(el.getAttribute('data-y'), 3218, 0, 20000);
        var plane = num(el.getAttribute('data-plane'), 0, 0, 3);
        var zoom = Math.min(MAX_ZOOM, num(el.getAttribute('data-zoom'), 8, 4, 20));
        var showMarker = el.getAttribute('data-marker') !== 'no';
        try {
            el.setAttribute('data-loaded', '1');
            var bounds = [[-16384, -32768], [65536, 65536]];
            var leaflet = L.map(el, {
                crs: L.CRS.LegacyScapeWiki,
                maxBounds: bounds,
                minZoom: 4,
                maxZoom: MAX_ZOOM,
                zoomControl: true,
                zoomSnap: 1
            });
            window.createLegacy667TileLayer(L, {
                getPlane: function () { return plane; },
                baseUrls: TILE_BASES,
                options: { bounds: bounds, maxZoom: MAX_ZOOM }
            }).addTo(leaflet);
            addMapIcons(leaflet, plane);
            addZoomPercent(leaflet);
            leaflet.setView(oldCoords(x, y, true), zoom, { animate: false });
            if (showMarker) {
                var raw = el.getAttribute('data-coords') || (x + ',' + y);
                raw.split('|').slice(0, 200).forEach(function (entry) {
                    var match = /^\s*(-?\d+)\s*,\s*(-?\d+)\s*$/.exec(entry);
                    if (!match) return;
                    var px = Number(match[1]), py = Number(match[2]);
                    L.marker(oldCoords(px, py, true))
                        .bindPopup('(' + px + ', ' + py + ')')
                        .addTo(leaflet);
                });
            }
            window.setTimeout(function () { leaflet.invalidateSize({animate: false}); }, 50);
            if (typeof ResizeObserver !== 'undefined') {
                var resizeTimer = null;
                var observer = new ResizeObserver(function () {
                    window.clearTimeout(resizeTimer);
                    resizeTimer = window.setTimeout(function () {
                        resizeKeepCentre(leaflet);
                    }, 140);
                });
                observer.observe(el);
            }
        } catch (error) {
            el.removeAttribute('data-loaded');
            el.removeAttribute('data-ls-legacy-queued');
            el.textContent = 'Unable to initialize map.';
            console.error('[LegacyScape] Old map failed:', error);
        }
    }
    function showSupportError() {
        pendingModernMaps.splice(0).forEach(function (frame) {
            frame.removeAttribute('data-ls-map-queued');
            frame.removeAttribute('data-ls-map-fs-pending');
            var target = frame.querySelector('.ls-osrs-map-placeholder');
            if (target) target.textContent = 'Map support could not load. Close and reopen the map to retry, or use the full map link.';
        });
        pendingLegacyMaps.splice(0).forEach(function (el) {
            el.removeAttribute('data-ls-legacy-queued');
            el.textContent = 'Could not load the map library.';
        });
    }
    function drainLegacyMaps() {
        if (!window.createLegacy667TileLayer || !window.Legacy667TileCoverage) {
            if (supportLoading) return;
            supportLoading = true;
            preconnect();
            loadSupport('legacy_tile_manifest.js', function (manifestOk) {
                if (!manifestOk) { supportLoading = false; showSupportError(); return; }
                loadSupport('legacy_tile_layer.js', function (layerOk) {
                    if (!layerOk) { supportLoading = false; showSupportError(); return; }
                    // Icons are optional: if they fail the maps still show terrain and pins.
                    loadSupport('legacy_map_icons.js', function () {
                        loadSupport('legacy_icon_layer.js', function () {
                            supportLoading = false;
                            drainLegacyMaps();
                        });
                    });
                });
            });
            return;
        }
        setupLegacyCRS();
        pendingModernMaps.splice(0).forEach(function (frame) { queueMap(frame, false); });
        pendingLegacyMaps.splice(0).forEach(function (el) { queueMap(el, true); });
    }
    function loadLegacyLeaflet(legacyNodes, modernNodes) {
        pendingLegacyMaps = pendingLegacyMaps.concat(legacyNodes || []);
        pendingModernMaps = pendingModernMaps.concat(modernNodes || []);
        if (initializedLeaflet) return drainLegacyMaps();
        if (leafletLoading) return;
        leafletLoading = true;

        if (!leafletCssRequested) {
            leafletCssRequested = true;
            loadFirstStylesheet([
                'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css',
                'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
            ]);
        }
        if (window.L && window.L.map) {
            initializedLeaflet = true;
            leafletLoading = false;
            return drainLegacyMaps();
        }
        loadFirstScript([
            'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js',
            'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
        ], function (ok) {
            leafletLoading = false;
            if (!ok) {
                pendingLegacyMaps.splice(0).forEach(function (el) {
                    el.removeAttribute('data-ls-legacy-queued');
                    el.textContent = 'Could not load the map library.';
                });
                pendingModernMaps.splice(0).forEach(function (frame) {
                    frame.removeAttribute('data-ls-map-queued');
                    var target = frame.querySelector('.ls-osrs-map-placeholder');
                    if (target) {
                        target.textContent = 'Could not load Leaflet. Please check your browser console.';
                        target.classList.add('ls-map-error');
                    }
                });
                console.error('[LegacyScape v4] Leaflet was blocked or could not be downloaded.');
                return;
            }
            initializedLeaflet = true;
            drainLegacyMaps();
        });
    }

    function prepareToggle(frame) {
        if (frame.getAttribute('data-ls-toggle-ready') === '1') return;
        frame.setAttribute('data-ls-toggle-ready', '1');
        var panel = document.createElement('div');
        panel.className = 'ls-map-panel';
        panel.id = 'ls-map-panel-' + (++toggleCount);
        while (frame.firstChild) panel.appendChild(frame.firstChild);
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'ls-map-toggle';
        button.textContent = 'Show map';
        button.setAttribute('aria-label', 'Show map');
        button.setAttribute('aria-haspopup', 'dialog');
        panel.hidden = true;
        frame.classList.add('ls-map-collapsible');
        frame.style.width = 'auto';
        frame.appendChild(button);
        frame.appendChild(panel);
        button.addEventListener('click', function () {
            // Like the OSRS wiki: "Show map" goes straight to the full-screen map;
            // closing it returns to the page with nothing left open.
            if (frame.getAttribute('data-ls-map-ready') !== '1') {
                frame.setAttribute('data-ls-map-fs-pending', '1');
                loadLegacyLeaflet([], [frame]);
            } else {
                openFullscreen(frame);
            }
        });
    }

    function initMaps(root) {
        if (!root || !root.querySelectorAll) return;
        var modern = [];
        if (root.matches && root.matches('.ls-osrs-map-frame') && root.getAttribute('data-ls-map-ready') !== '1') modern.push(root);
        root.querySelectorAll('.ls-osrs-map-frame:not([data-ls-map-ready="1"])').forEach(function (el) {modern.push(el);});
        var legacy = [];
        if (root.matches && root.matches('.rs-map') && root.getAttribute('data-loaded') !== '1') legacy.push(root);
        root.querySelectorAll('.rs-map:not([data-loaded="1"])').forEach(function (el) { legacy.push(el); });
        modern.forEach(function (frame) {
            if (frame.getAttribute('data-ls-map-lazy') === '1' || frame.closest('td')) {
                prepareToggle(frame);
                return;
            }
            // Do not start every map on the page at once; wait until it is
            // close to the viewport. The queue still renders them one by one.
            observeMap(frame, false);
        });
        legacy.forEach(function (el) { observeMap(el, true); });
    }

    function initChargeSwitchers(root) {
        root.querySelectorAll('.infobox-switcher').forEach(function (switcher) {
            if (switcher.getAttribute('data-ls-switch-ready') === '1') return;
            switcher.setAttribute('data-ls-switch-ready', '1');
            switcher.querySelectorAll('.infobox-switcher-tab').forEach(function (tab) {
                tab.addEventListener('click', function () {
                    switcher.querySelectorAll('.infobox-switcher-tab').forEach(function (t) {
                        t.classList.remove('infobox-switcher-active');
                    });
                    tab.classList.add('infobox-switcher-active');
                    var caption = switcher.nextElementSibling && switcher.nextElementSibling.querySelector('caption');
                    if (caption && /^\d+$/.test(tab.dataset.charge || '')) {
                        caption.textContent = caption.textContent.replace(/\s*\(\d+\)\s*$/, '') + ' (' + tab.dataset.charge + ')';
                    }
                });
            });
        });
    }
    function initVersionSwitchers(root) {
        root.querySelectorAll('.infobox-switch[data-resource-class]').forEach(function (box) {
            if (box.getAttribute('data-ls-versions-ready') === '1') return;
            var selector = box.getAttribute('data-resource-class');
            var resources = box.nextElementSibling;
            while (resources && !resources.matches(selector)) resources = resources.nextElementSibling;
            if (!resources) return;
            box.setAttribute('data-ls-versions-ready', '1');
            var buttons = box.querySelectorAll('[data-switch-index]');
            function select(index) {
                box.querySelectorAll('[data-attr-param]').forEach(function (cell) {
                    var param = cell.getAttribute('data-attr-param');
                    var group = Array.from(resources.children).find(function (node) { return node.getAttribute('data-attr-param') === param; });
                    if (!group) return;
                    var source = group.querySelector('[data-attr-index="' + index + '"]') || group.querySelector('[data-attr-index="0"]');
                    if (!source) return;
                    cell.replaceChildren.apply(cell, Array.from(source.childNodes).map(function (node) { return node.cloneNode(true); }));
                });
                buttons.forEach(function (button) {
                    var active = button.getAttribute('data-switch-index') === index;
                    button.classList.toggle('selected', active);
                    button.setAttribute('aria-pressed', String(active));
                });
            }
            buttons.forEach(function (button) {
                button.setAttribute('role', 'button');
                button.tabIndex = 0;
                function choose() { select(button.getAttribute('data-switch-index')); }
                button.addEventListener('click', choose);
                button.addEventListener('keydown', function (event) {
                    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(); }
                });
            });
            // Preserve the server-rendered default variant until a user chooses another.
            var initialButton = box.querySelector('[data-switch-index].selected') || buttons[0];
            buttons.forEach(function (button) { button.setAttribute('aria-pressed', String(button === initialButton)); });
        });
    }
    function initChecklists(root) {
        root.querySelectorAll('.quest-checklist-wrapper').forEach(function (wrapper) {
            if (wrapper.getAttribute('data-ls-checklist-ready') === '1') return;
            wrapper.setAttribute('data-ls-checklist-ready', '1');
            wrapper.querySelectorAll('li').forEach(function (li) {
                // Do not duplicate checkboxes already supplied by another script/template.
                if (li.querySelector(':scope > input[type="checkbox"]')) return;
                var cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.style.marginRight = '6px';
                cb.style.cursor = 'pointer';
                cb.style.accentColor = '#c9a84c';
                li.prepend(cb);
            });
            var uncheck = wrapper.querySelector('.checklist-uncheck');
            if (uncheck) {
                var link = document.createElement('a');
                link.href = '#';
                link.textContent = 'uncheck all';
                link.style.fontSize = '0.85em';
                link.addEventListener('click', function (e) {
                    e.preventDefault();
                    wrapper.querySelectorAll('input[type="checkbox"]').forEach(function (cb) { cb.checked = false; });
                });
                uncheck.textContent = '[';
                uncheck.appendChild(link);
                uncheck.appendChild(document.createTextNode(']'));
            }
        });
    }
    function init(root) {
        if (!root) return;
        initMaps(root);
        if (root.querySelectorAll) {
            initChargeSwitchers(root);
            initVersionSwitchers(root);
            initChecklists(root);
        }
    }
    if (typeof mw !== 'undefined' && mw.hook) {
        mw.hook('wikipage.content').add(function ($content) {
            init(($content && $content[0]) || document);
        });
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { init(document); });
    } else {
        init(document);
    }
}());


/* LegacyScape 667 WikiSync: load only on pages using Template:Sync. */
(function () {
    var loaded = false;
    function loadSync() {
        if (loaded || !document.querySelector('.ls-wiki-sync')) { return; }
        loaded = true;
        mw.loader.load('/w/index.php?title=MediaWiki:WikiSync.css&action=raw&ctype=text/css&v=3', 'text/css');
        mw.loader.load('/w/index.php?title=MediaWiki:WikiSync.js&action=raw&ctype=text/javascript&v=3');
    }
    mw.hook('wikipage.content').add(loadSync);
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', loadSync); } else { loadSync(); }
}());


/* Local 2011 equipment buttons; no external data calls. */
mw.hook('wikipage.content').add(function ($content) {
 $content.find('table.equipment').each(function () {
  var table=this;
  if(table.dataset.lsEquipmentBound)return;
  table.dataset.lsEquipmentBound='1';
  table.querySelectorAll('.equipment-statsbutton,.equipment-ikodbutton').forEach(function(button){
   function activate(){
    var kept=button.classList.contains('equipment-ikodbutton');
    var stats=table.querySelector('.equipment-stats'),ikod=table.querySelector('.equipment-ikod');
    if(stats)stats.style.display=kept?'none':'table-cell';
    if(ikod)ikod.style.display=kept?'table-cell':'none';
    table.querySelectorAll('.equipment-statsbutton,.equipment-ikodbutton').forEach(function(b){b.setAttribute('aria-pressed',String(b===button));});
   }
   button.addEventListener('click',activate);
   button.addEventListener('keydown',function(event){if(event.key==='Enter'||event.key===' '){event.preventDefault();activate();}});
  });
 });
});
/* Keyboard access for the homepage's native Citizen search trigger. */
mw.hook('wikipage.content').add(function ($content) {
 $content.find('.citizen-search-trigger').each(function () {
  var trigger=this;
  trigger.setAttribute('tabindex','0');
  trigger.setAttribute('role','button');
  if(trigger.dataset.lsKeyboardSearch)return;
  trigger.dataset.lsKeyboardSearch='1';
  trigger.addEventListener('keydown',function(event){
   if(event.key!=='Enter' && event.key!==' ')return;
   event.preventDefault();
   var summary=document.querySelector('#citizen-search-summary');
   if(summary)summary.click();
  });
 });
});
/* OSRS Loadout export button; uses the code generated by Module:Loadout. */
mw.hook('wikipage.content').add(function($content){
 $content.find('.loadout-code').each(function(){
  var code=this;if(code.dataset.copyBound)return;code.dataset.copyBound='1';
  var button=document.createElement('button');button.type='button';button.className='mw-ui-button loadout-copy-button';button.textContent='Copy Banktag Loadout';
  button.addEventListener('click',function(){navigator.clipboard.writeText(code.textContent).then(function(){button.textContent='Copied';setTimeout(function(){button.textContent='Copy Banktag Loadout';},3000);}).catch(function(){button.textContent='Copy unavailable';code.style.display='block';});});
  code.after(button);
 });
});

/* ============================================================
   Classic RuneScape 2011 theme toggle
   Cycles Auto -> Light -> Dark. Citizen reads
   localStorage.mwclientpreferences in <head> before first paint,
   so the saved choice survives reloads without a flash.
   ============================================================ */
(function () {
    'use strict';

    var STORAGE_KEY = 'mwclientpreferences';
    var THEME_PREFIX = 'skin-theme-clientpref-';
    var THEME_CLASSES = ['skin-theme-clientpref-os', 'skin-theme-clientpref-day', 'skin-theme-clientpref-night', 'skin-theme-clientpref-black'];
    var MODES = ['auto', 'day', 'night'];
    var LABELS = {
        auto: 'Theme: Auto (follow system)',
        day: 'Theme: Classic Light',
        night: 'Theme: Classic Dark'
    };

    function readPrefs() {
        try {
            var raw = window.localStorage.getItem(STORAGE_KEY) || '';
            return raw.split(',').filter(function (item) { return item; });
        } catch (e) {
            return [];
        }
    }

    function storedMode() {
        var prefs = readPrefs();
        for (var i = 0; i < prefs.length; i++) {
            if (prefs[i].indexOf(THEME_PREFIX) === 0) {
                var value = prefs[i].slice(THEME_PREFIX.length);
                return value === 'black' ? 'night' : value;
            }
        }
        var match = document.documentElement.className.match(/skin-theme-clientpref-(os|day|night|black)/);
        if (match) {
            return match[1] === 'black' ? 'night' : match[1];
        }
        return 'auto';
    }

    function saveMode(mode) {
        var prefs = readPrefs().filter(function (item) {
            return item.indexOf(THEME_PREFIX) !== 0;
        });
        prefs.push(THEME_PREFIX + (mode === 'auto' ? 'os' : mode));
        try {
            window.localStorage.setItem(STORAGE_KEY, prefs.join(','));
        } catch (e) {
            /* Private browsing or blocked storage: the class change still works for this page. */
        }
    }

    function applyMode(mode) {
        var el = document.documentElement;
        THEME_CLASSES.forEach(function (name) { el.classList.remove(name); });
        el.classList.add(THEME_PREFIX + (mode === 'auto' ? 'os' : mode));
        if (typeof window.clientPrefs === 'function') {
            window.clientPrefs();
        }
    }

    function updateButton() {
        var button = document.getElementById('ls-theme-toggle');
        if (!button) {
            return;
        }
        var mode = storedMode();
        if (MODES.indexOf(mode) < 0) {
            mode = 'auto';
        }
        button.setAttribute('data-mode', mode);
        button.setAttribute('aria-label', LABELS[mode]);
        button.title = LABELS[mode];
    }

    function cycleTheme() {
        var current = storedMode();
        var index = MODES.indexOf(current);
        if (index < 0) {
            index = 0;
        }
        var next = MODES[(index + 1) % MODES.length];
        saveMode(next);
        applyMode(next);
        updateButton();
    }

    function icon(name) {
        if (name === 'day') {
            return '<svg data-theme-icon="day" viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="10" cy="10" r="3.4"/><path d="M10 1.6v2.2M10 16.2v2.2M1.6 10h2.2M16.2 10h2.2M4.1 4.1l1.6 1.6M14.3 14.3l1.6 1.6M15.9 4.1l-1.6 1.6M5.7 14.3l-1.6 1.6"/></svg>';
        }
        if (name === 'night') {
            return '<svg data-theme-icon="night" viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="currentColor"><path d="M13.2 1.4a8.7 8.7 0 1 0 5.4 12.9A9.3 9.3 0 0 1 13.2 1.4Z"/></svg>';
        }
        return '<svg data-theme-icon="auto" viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="6.4"/><path d="M10 3.6v12.8A6.4 6.4 0 0 0 10 3.6Z" fill="currentColor" stroke="none"/></svg>';
    }

    function addButton() {
        var header = document.querySelector('.citizen-header');
        if (!header || document.getElementById('ls-theme-toggle')) {
            return;
        }

        var button = document.createElement('button');
        button.type = 'button';
        button.id = 'ls-theme-toggle';
        button.className = 'ls-theme-toggle';
        button.innerHTML = icon('auto') + icon('day') + icon('night');
        button.addEventListener('click', cycleTheme);

        var preferences = header.querySelector('.citizen-preferences-dropdown');
        if (preferences && preferences.parentNode === header) {
            header.insertBefore(button, preferences);
        } else {
            header.appendChild(button);
        }
        updateButton();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', addButton);
    } else {
        addButton();
    }

    window.addEventListener('storage', function (event) {
        if (event.key === STORAGE_KEY) {
            if (typeof window.clientPrefs === 'function') {
                window.clientPrefs();
            }
            updateButton();
        }
    });
}());
