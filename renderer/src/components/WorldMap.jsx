import React, { useState, useEffect, useRef } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';

const GEO_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';

const NUM_TO_A2 = {
  4:'AF',8:'AL',12:'DZ',24:'AO',32:'AR',36:'AU',40:'AT',50:'BD',56:'BE',68:'BO',
  76:'BR',100:'BG',116:'KH',120:'CM',124:'CA',144:'LK',152:'CL',156:'CN',170:'CO',
  180:'CD',188:'CR',191:'HR',192:'CU',196:'CY',203:'CZ',208:'DK',218:'EC',818:'EG',
  222:'SV',231:'ET',246:'FI',250:'FR',276:'DE',288:'GH',300:'GR',320:'GT',324:'GN',
  332:'HT',340:'HN',348:'HU',356:'IN',360:'ID',364:'IR',368:'IQ',372:'IE',376:'IL',
  380:'IT',388:'JM',392:'JP',400:'JO',404:'KE',408:'KP',410:'KR',414:'KW',418:'LA',
  422:'LB',430:'LR',434:'LY',442:'LU',450:'MG',484:'MX',504:'MA',508:'MZ',516:'NA',
  524:'NP',528:'NL',554:'NZ',558:'NI',566:'NG',578:'NO',586:'PK',591:'PA',598:'PG',
  600:'PY',604:'PE',608:'PH',616:'PL',620:'PT',630:'PR',634:'QA',642:'RO',643:'RU',
  682:'SA',686:'SN',694:'SL',706:'SO',710:'ZA',724:'ES',752:'SE',756:'CH',760:'SY',
  762:'TJ',764:'TH',788:'TN',792:'TR',800:'UG',804:'UA',784:'AE',826:'GB',840:'US',
  858:'UY',860:'UZ',862:'VE',704:'VN',887:'YE',894:'ZM',716:'ZW',702:'SG',344:'HK',
  158:'TW',112:'BY',440:'LT',428:'LV',233:'EE',498:'MD',352:'IS',688:'RS',
  705:'SI',703:'SK',496:'MN',458:'MY',104:'MM',
};

export default function WorldMap({ routingMap, selectedCountry, currentCountry, hoveredCountry, onCountrySelect, onHover }) {
  const [geographies, setGeographies] = useState([]);
  const [dims, setDims] = useState({ w: 900, h: 500 });
  const mapRef = useRef(null);

  useEffect(() => {
    if (!mapRef.current) return;
    const ro = new ResizeObserver(() => {
      if (mapRef.current)
        setDims({ w: mapRef.current.offsetWidth, h: mapRef.current.offsetHeight });
    });
    ro.observe(mapRef.current);
    setDims({ w: mapRef.current.offsetWidth, h: mapRef.current.offsetHeight });
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    fetch(GEO_URL)
      .then(r => r.json())
      .then(world => setGeographies(feature(world, world.objects.countries).features))
      .catch(console.error);
  }, []);

  const projection = geoMercator()
    .scale(dims.w / 5.8)
    .center([0, 20])
    .translate([dims.w / 2, dims.h / 2]);

  const pathGen = geoPath().projection(projection);

  return (
    <div ref={mapRef} style={{ flex:1, position:'relative', overflow:'hidden', minWidth:0 }}>
      <svg width={dims.w} height={dims.h} style={{ display:'block' }}>
        {geographies.map((geo, i) => {
          const alpha2 = NUM_TO_A2[parseInt(geo.id, 10)] || null;
          const tier   = alpha2 ? (routingMap[alpha2] || 'none') : 'none';
          const sel    = alpha2 === selectedCountry || alpha2 === currentCountry;
          const hov    = alpha2 === hoveredCountry;
          let fill = '#1a1a2e';
          if (tier === 'proxy')    fill = (sel||hov) ? '#5DCAA5' : '#1D9E75';
          else if (tier === 'tor') fill = (sel||hov) ? '#EF9F27' : '#8B6010';
          else if (hov)            fill = '#333344';
          const d = pathGen(geo);
          if (!d) return null;
          return (
            <path
              key={`geo-${geo.id ?? i}`}
              d={d}
              fill={fill}
              stroke="#0f1117"
              strokeWidth={0.5}
              style={{ cursor: tier !== 'none' ? 'pointer' : 'default', pointerEvents:'all' }}
              onClick={() => { if (tier !== 'none') onCountrySelect(alpha2); }}
              onMouseEnter={() => onHover(alpha2)}
              onMouseLeave={() => onHover(null)}
            />
          );
        })}
      </svg>
      <div className="map-legend">
        <div className="legend-item"><span className="legend-dot" style={{ background:'#1D9E75' }} /><span>Dedicated node</span></div>
        <div className="legend-item"><span className="legend-dot" style={{ background:'#EF9F27' }} /><span>Tor routed</span></div>
        <div className="legend-item"><span className="legend-dot" style={{ background:'#888780' }} /><span>Unavailable</span></div>
      </div>
    </div>
  );
}
