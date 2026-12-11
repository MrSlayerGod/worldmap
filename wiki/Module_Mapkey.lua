-- 2011-safe Mapkey for LegacyScape.
-- Compatible with OSRS {{Mapkey}} arguments: title, col, borders, width, lineN, titleN.
-- Uses core mw.html only (no Module:Mw.html extension dependency).
local p = {}

function p.main(frame)
	local args = frame:getParent().args
	return tostring(p._main(args))
end

local shapes = {
	bar = { height = '4px', width = '16px' },
	vbar = { width = '4px', height = '16px' },
	dot = { ['border-radius'] = '10px' },
	polygon = { ['border-radius'] = '2px', width = '14px', height = '14px' },
	circle = { ['border-radius'] = '10px', width = '14px', height = '14px' },
	diamond = { transform = 'scale(0.8) rotate(45deg)' },
	triangle = { ['clip-path'] = 'polygon(50% 0, 100% 100%, 0% 100%, 0 100%)', transform = 'scale(1.2,1)' }
}

function p._main(args)
	local lines = 0
	for k in pairs(args) do
		if type(k) == 'string' then
			local n = tonumber(k:match('^line(%d+)$'))
			if n and n > lines then lines = n end
		end
	end

	local root = mw.html.create('div')
		:addClass('ls-mapkey')
		:css('margin', '4px 0')
	if args.borders == 'yes' then
		root:css('border', '1px solid var(--ls-border, #493923)')
			:css('background', 'var(--ls-panel, #e8dfc9)')
	end
	if args.width and args.width ~= '' then
		root:css('width', tostring(args.width):gsub('px$', '') .. 'px')
	end

	if args.title and args.title ~= '' then
		root:tag('div')
			:css('font-weight', 'bold')
			:css('text-align', 'center')
			:css('padding', '4px 6px')
			:css('background', 'var(--ls-panel-alt, #f0e7d3)')
			:css('border-bottom', '1px solid var(--ls-border, #493923)')
			:wikitext(args.title)
			:done()
	end

	local list = root:tag('ul')
		:css('list-style', 'none')
		:css('margin', '0')
		:css('padding', '4px 6px')
		:css('display', 'flex')
		:css('flex-flow', 'row wrap')

	local col = tonumber(args.col)
	local colWidth = col and col >= 1 and ('calc(100% / ' .. tostring(math.floor(col)) .. ')') or nil

	local i = 1
	while i <= lines do
		local lineNum = 'line' .. i
		local titleNum = 'title' .. i

		if args[titleNum] and args[titleNum] ~= '' then
			list:tag('div')
				:css('width', '100%')
				:css('font-weight', 'bold')
				:css('padding', '3px 0')
				:css('border-bottom', '1px solid var(--ls-border-light, #d5c49a)')
				:wikitext(args[titleNum])
				:done()
		end

		local line = list:tag('li')
			:css('display', 'flex')
			:css('align-items', 'center')
			:css('min-height', '20px')
			:css('padding', '3px 0')
			:css('box-sizing', 'border-box')
		if colWidth then
			line:css('flex', '1 1 ' .. colWidth)
			line:css('max-width', colWidth)
			line:css('padding-right', '8px')
		else
			line:css('flex', '1 1 100%')
		end

		local raw = args[lineNum] or ''
		local isAlt = raw:find('^alt%.%.%.') ~= nil
		local shape, value, label
		if isAlt then
			shape, value, label = 'alt', raw:match('^alt%.%.%.(.-),text=(.*)$')
		else
			shape, value, label = raw:match('^(%w*)%.%.%.(.-),text=(.*)$')
		end

		if shape then
			local swatch = line:tag('div')
				:css('min-width', '24px')
				:css('padding-right', '6px')
				:css('text-align', 'center')

			if shape == 'alt' then
				swatch:wikitext(value)
			else
				local box = swatch:tag('div')
					:css('height', '16px')
					:css('width', '16px')
					:css('margin', '0 auto')
					:css('box-sizing', 'border-box')

				local c1, c2 = value, nil
				if shape == 'polygon' or shape == 'circle' then
					local a, b = value:match('^(.*)&(.*)$')
					if a then c1, c2 = a, b end
				end

				if (shape == 'polygon' or shape == 'circle') and c1 == '' then
					box:css('background', '#3388ff7d')
					box:css('border', '3px solid ' .. ((c2 and c2 ~= '') and c2 or '#3388ff'))
				else
					box:css('background', c1)
					box:css('border', '1px solid #493923')
				end

				local s = shapes[shape]
				if s then
					for prop, val in pairs(s) do box:css(prop, val) end
				end
			end

			line:tag('div')
				:css('padding-left', '4px')
				:css('flex', '1')
				:wikitext(label or '')
				:done()
		else
			line:wikitext(raw)
		end

		i = i + 1
	end

	return root
end

return p