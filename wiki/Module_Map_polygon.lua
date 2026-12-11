-- 2011-safe Map polygon helper for LegacyScape.
-- Builds a polygon directly through Module:Map (no OSRS music Bucket, no nested template expansion).
-- Usage:
--   {{Map polygon|3220,3218|3230,3218|3230,3228|3220,3228|plane=0}}
--   {{Map polygon|coords=3220,3218|3230,3218|3230,3228|plane=0}}
--   {{Map polygon|json=[[ [3220,3218],[3230,3218],[3230,3228] ]]}}
local p = {}
local map = require('Module:Map')

function p.main(frame)
	return p._main(frame:getParent().args)
end

local function trim(s)
	if s == nil then return '' end
	return (mw.text.trim(tostring(s)))
end

local function isSet(v)
	return v ~= nil and trim(v) ~= ''
end

local function addPair(pts, v)
	local s = trim(v)
	local x, y = s:match('^(%-?%d+)%s*,%s*(%-?%d+)$')
	if x and y then
		table.insert(pts, x .. ',' .. y)
		return true
	end
	return false
end

function p._main(args)
	local pts = {}

	-- Positional coordinate pairs
	for i = 1, 100 do
		local v = args[i]
		if not isSet(v) then break end
		addPair(pts, v)
	end

	-- coords= "x,y|x,y|..." or "x,y x,y ..."
	if #pts < 3 and isSet(args.coords) then
		for x, y in trim(args.coords):gmatch('(%-?%d+)%s*,%s*(%-?%d+)') do
			table.insert(pts, x .. ',' .. y)
		end
	end

	-- json= [[[x,y],...]] or [[x,y],...]
	if #pts < 3 and isSet(args.json) then
		local ok, decoded = pcall(mw.text.jsonDecode, args.json)
		if ok and type(decoded) == 'table' then
			local ring = decoded[1] and type(decoded[1][1]) == 'table' and decoded[1] or decoded
			for _, pair in ipairs(ring) do
				if type(pair) == 'table' and pair[1] and pair[2] then
					table.insert(pts, tostring(pair[1]) .. ',' .. tostring(pair[2]))
				end
			end
		end
	end

	if #pts < 3 then
		return tostring(mw.html.create('span')
			:addClass('error')
			:wikitext("Map polygon unavailable: provide at least 3 coordinate pairs (x,y). LegacyScape does not use OSRS music map buckets."))
	end

	local mapArgs = {
		mtype = 'polygon',
		plane = isSet(args.plane) and args.plane or (isSet(args.z) and args.z) or '0',
		mapID = isSet(args.mapID) and args.mapID or (isSet(args.mapid) and args.mapid) or '0',
		stroke = isSet(args.stroke) and args.stroke or args.color,
		fill = args.fill,
		['fill-opacity'] = args['fill-opacity'] or args.fillopacity or args.opacity,
		['stroke-width'] = args['stroke-width'] or args.strokeWidth,
		width = args.width,
		height = args.height,
		align = args.align,
		text = args.text,
		zoom = args.zoom
	}
	for i, pt in ipairs(pts) do
		mapArgs[i] = pt
	end

	return map.buildMap(mapArgs)
end

return p