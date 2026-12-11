-- 2011-safe Tile markers button for LegacyScape.
-- Renders RuneLite-style tile-marker JSON as small map rectangles via Module:Map.
-- Preview only (no OSRS copy-to-clipboard gadget on LegacyScape).
local p = {}
local map = require('Module:Map')
local defaultHexColor = '#FF3388FF'

function p.main(frame)
	return p._main(frame:getParent().args)
end

function p._main(args)
	local parsedArgs = parseArgs(args)
	local ok, jsonContent = pcall(mw.loadJsonData, parsedArgs.jsonPage)
	if not ok or type(jsonContent) ~= 'table' then
		return tostring(mw.html.create('small')
			:css('color', '#a33')
			:wikitext('Tile markers unavailable: JSON page not found or invalid (expected RuneLite tile-marker JSON).'))
	end

	local splitJson = splitOnPlane(jsonContent)
	local containerDiv = mw.html.create('div'):addClass('ls-tilemarkers')
	if parsedArgs.showpreview then
		local previewNodes = renderMapPreview(splitJson, parsedArgs)
		if previewNodes[1] then containerDiv:node(previewNodes[1]) end
	end
	return tostring(containerDiv)
end

function parseArgs(args)
	local newArgs = {}
	if args[1] == nil or args[1] == '' then
		error('[Module:Tile markers button] Argument 1 (JSON page) must not be nil.')
	end
	newArgs.jsonPage = args[1]
	if args[2] ~= nil and args[2] ~= '' then newArgs.pageName = args[2] end

	if args.x ~= nil or args.y ~= nil then
		if args.x == nil or args.x == '' or args.y == nil or args.y == '' then
			error('[Module:Tile markers button] Both x and y must be specified when overriding the map location.')
		end
		newArgs.x = args.x
		newArgs.y = args.y
	end
	if args.zoom ~= nil then
		if args.zoom == '' then error('[Module:Tile markers button] zoom cannot be blank') end
		newArgs.zoom = args.zoom
	end
	if args.align ~= nil and args.align ~= '' then newArgs.align = args.align end
	newArgs.showpreview = parseBoolean(args.showpreview, true)
	return newArgs
end

function renderMapPreview(splitJson, parsedArgs)
	local mapNodes = {}
	for plane, tiles in pairs(splitJson) do
		local mapArgs = {}
		mapArgs.mapID = '0'
		mapArgs.plane = plane
		if parsedArgs.x ~= nil then
			mapArgs.x = parsedArgs.x
			mapArgs.y = parsedArgs.y
		end
		if parsedArgs.zoom ~= nil then mapArgs.zoom = parsedArgs.zoom end
		if parsedArgs.align ~= nil then mapArgs.align = parsedArgs.align end

		local group = string.gsub(parsedArgs.pageName or parsedArgs.jsonPage, '%A', '')
		for _, tileMarker in ipairs(tiles) do
			local worldX, worldY = extractCoordsFromTilemarker(tileMarker)
			if worldX and worldY then
				local color = extractColorFromTilemarker(tileMarker)
				local anon = 'mtype:rectangle,rectX:1,rectY:1,stroke-width:1.5'
				if group ~= '' then anon = anon .. ',group:' .. group end
				if color then anon = anon .. ',stroke:' .. color .. ',fill:' .. color end
				anon = anon .. ',' .. worldX .. ',' .. worldY
				table.insert(mapArgs, anon)
			end
		end
		table.insert(mapNodes, map.buildMap(mapArgs))
		break -- only the first plane is previewed
	end
	return mapNodes
end

function extractCoordsFromTilemarker(tileMarker)
	local regionId = tonumber(tileMarker.regionId)
	if not regionId then return nil, nil end
	local regionX = tonumber(tileMarker.regionX) or 0
	local regionY = tonumber(tileMarker.regionY) or 0
	local worldX = math.floor(regionId / 256) * 64 + regionX
	local worldY = (regionId % 256) * 64 + regionY
	return worldX, worldY
end

function extractColorFromTilemarker(tileMarker)
	local rawColorHex = tileMarker.color or tileMarker.colour or defaultHexColor
	if string.len(rawColorHex) > 7 then
		return '#' .. string.sub(rawColorHex, 4)
	end
	return rawColorHex
end

function splitOnPlane(json)
	local planeTiles = {}
	for _, tile in ipairs(json) do
		local plane = tile.z ~= nil and tostring(tile.z) or '0'
		if not planeTiles[plane] then planeTiles[plane] = {} end
		table.insert(planeTiles[plane], tile)
	end
	return planeTiles
end

function parseBoolean(inputStr, default)
	if inputStr == nil then return default end
	local v = string.lower(tostring(inputStr))
	return v == 'yes' or v == 'y' or v == 'true' or v == 't' or v == '1'
end

return p