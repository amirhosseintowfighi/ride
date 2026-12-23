-- osm2pgsql flex style for رکاب (D-034). Writes raw-ish rows into schema `osm_import`;
-- merge.sql then normalises them into the app tables. Run via data/osm/import.sh.
-- Data: © OpenStreetMap contributors, ODbL 1.0.

local schema = 'osm_import'

local tables = {}

tables.provinces = osm2pgsql.define_relation_table('provinces', {
    { column = 'iso', type = 'text' },
    { column = 'name', type = 'text' },
    { column = 'name_fa', type = 'text' },
    { column = 'name_en', type = 'text' },
    { column = 'geom', type = 'multipolygon', projection = 4326, not_null = true },
}, { schema = schema })

tables.settlements = osm2pgsql.define_node_table('settlements', {
    { column = 'place', type = 'text', not_null = true },
    { column = 'name', type = 'text', not_null = true },
    { column = 'name_fa', type = 'text' },
    { column = 'name_en', type = 'text' },
    { column = 'population', type = 'text' },
    { column = 'geom', type = 'point', projection = 4326, not_null = true },
}, { schema = schema })

tables.roads = osm2pgsql.define_way_table('roads', {
    { column = 'highway', type = 'text', not_null = true },
    { column = 'surface', type = 'text' },
    { column = 'name', type = 'text' },
    { column = 'name_fa', type = 'text' },
    { column = 'ref', type = 'text' },
    { column = 'maxspeed', type = 'text' },
    { column = 'oneway', type = 'text' },
    { column = 'toll', type = 'text' },
    { column = 'motorcycle', type = 'text' },
    { column = 'geom', type = 'linestring', projection = 4326, not_null = true },
}, { schema = schema })

tables.pois = osm2pgsql.define_table({
    name = 'pois',
    schema = schema,
    ids = { type = 'any', type_column = 'osm_type', id_column = 'osm_id' },
    columns = {
        { column = 'category', type = 'text', not_null = true },
        { column = 'name', type = 'text', not_null = true },
        { column = 'name_fa', type = 'text' },
        { column = 'name_en', type = 'text' },
        { column = 'phone', type = 'text' },
        { column = 'opening_hours', type = 'text' },
        { column = 'addr', type = 'text' },
        { column = 'geom', type = 'point', projection = 4326, not_null = true },
    },
})

local SETTLEMENT = { city = true, town = true, village = true, hamlet = true }

-- road classes the app cares about (others: footways, paths, … are ignored)
local HIGHWAY = {
    motorway = true, motorway_link = true, trunk = true, trunk_link = true,
    primary = true, primary_link = true, secondary = true, secondary_link = true,
    tertiary = true, tertiary_link = true, unclassified = true, residential = true,
    living_street = true, service = true, track = true,
}

-- OSM tags → our seeded categories (apps/api/prisma/seed.ts). Order matters: first match wins.
local function category(t)
    if t.amenity == 'fuel' then return 'fuel' end
    if t.amenity == 'hospital' or t.healthcare == 'hospital' then return 'hospital' end
    if t.shop == 'motorcycle_repair' or t.shop == 'motorcycle' or t.shop == 'car_repair' or t.shop == 'tyres' then return 'repair' end
    if t.highway == 'rest_area' or t.highway == 'services' then return 'rest' end
    if t.tourism == 'camp_site' then return 'camp' end
    if t.tourism == 'hotel' or t.tourism == 'motel' or t.tourism == 'guest_house' or t.tourism == 'hostel' then return 'hotel' end
    if t.amenity == 'restaurant' or t.amenity == 'fast_food' then return 'restaurant' end
    if t.tourism == 'attraction' or t.tourism == 'viewpoint' or t.natural == 'waterfall'
        or t.historic == 'castle' or t.historic == 'monument' or t.historic == 'archaeological_site' or t.historic == 'ruins' then
        return 'attraction'
    end
    return nil
end

local function addr(t)
    local parts = {}
    for _, k in ipairs({ 'addr:city', 'addr:street', 'addr:full' }) do
        if t[k] then parts[#parts + 1] = t[k] end
    end
    if #parts == 0 then return nil end
    return table.concat(parts, '، ')
end

local function poi_row(t, geom)
    local c = category(t)
    local name = t['name:fa'] or t.name
    if not c or not name then return nil end -- unnamed POIs are useless in a search index
    return {
        category = c, name = name, name_fa = t['name:fa'], name_en = t['name:en'],
        phone = t.phone or t['contact:phone'], opening_hours = t.opening_hours, addr = addr(t), geom = geom,
    }
end

function osm2pgsql.process_node(object)
    local t = object.tags
    if SETTLEMENT[t.place] and t.name then
        tables.settlements:insert({
            place = t.place, name = t.name, name_fa = t['name:fa'], name_en = t['name:en'],
            population = t.population, geom = object:as_point(),
        })
    end
    local row = poi_row(t, object:as_point())
    if row then tables.pois:insert(row) end
end

function osm2pgsql.process_way(object)
    local t = object.tags
    if HIGHWAY[t.highway] then
        tables.roads:insert({
            highway = t.highway, surface = t.surface, name = t.name, name_fa = t['name:fa'], ref = t.ref,
            maxspeed = t.maxspeed, oneway = t.oneway, toll = t.toll, motorcycle = t.motorcycle,
            geom = object:as_linestring(),
        })
    end
    if object.is_closed then
        local row = poi_row(t, object:as_polygon():centroid())
        if row then tables.pois:insert(row) end
    end
end

function osm2pgsql.process_relation(object)
    local t = object.tags
    if t.type == 'boundary' and t.boundary == 'administrative' and t.admin_level == '4' then
        local iso = t['ISO3166-2']
        if iso and iso:sub(1, 3) == 'IR-' then
            tables.provinces:insert({
                iso = iso, name = t.name, name_fa = t['name:fa'], name_en = t['name:en'],
                geom = object:as_multipolygon(),
            })
        end
    end
end
