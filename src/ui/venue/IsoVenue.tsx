import { partDef, partTier, venueEffects, venueOf, type Club, type VenuePartId, type VenueArea, type Weather } from '../../engine';
import { supportRooms } from './rooms';
import { Box, Hotspot, Line, Quad } from './iso';

interface Props {
  club: Club;
  area: VenueArea;
  selected: VenuePartId | 'level' | null;
  onSelect: (id: VenuePartId | 'level') => void;
  weather: Weather;
  cutaway: boolean;
}

const LINE = 'rgba(255,255,255,0.9)';

function CourtLines({ cx = 0, cz = 0, y = 0.05 }: { cx?: number; cz?: number; y?: number }) {
  const x0 = cx - 20, x1 = cx + 20, z0 = cz - 10, z1 = cz + 10;
  return (
    <g>
      <Line from={[x0, y, z0]} to={[x1, y, z0]} color={LINE} />
      <Line from={[x0, y, z1]} to={[x1, y, z1]} color={LINE} />
      <Line from={[x0, y, z0]} to={[x0, y, z1]} color={LINE} />
      <Line from={[x1, y, z0]} to={[x1, y, z1]} color={LINE} />
      <Line from={[cx, y, z0]} to={[cx, y, z1]} color={LINE} />
    </g>
  );
}

function Korf({ x, z, tier = 0 }: { x: number; z: number; tier?: number }) {
  return (
    <g>
      <Line from={[x, 0, z]} to={[x, 3.5, z]} color="#cbd5e1" width={0.35} />
      <Box x={x - 0.5} z={z - 0.5} w={1} d={1} y={3.1} h={0.6} color={tier > 1 ? '#f59e0b' : '#facc15'} />
    </g>
  );
}

export function IsoVenue({ club, area, selected, onSelect, weather, cutaway }: Props) {
  const venue = venueOf(club);
  const level = club.facilityLevel ?? 1;
  const tier = (id: VenuePartId) => partTier(club, id);
  const spot = (id: VenuePartId, anchor: [number, number, number], children?: React.ReactNode) => {
    const def = partDef(id);
    return (
      <g key={`${id}-${tier(id)}`} className="km-grow">
      <Hotspot
        label={`${def.label}: tier ${tier(id)} of ${def.maxTier}`}
        icon={def.icon}
        anchor={anchor}
        built={tier(id) > 0}
        selected={selected === id}
        onSelect={() => onSelect(id)}
      >
        {children}
      </Hotspot>
      </g>
    );
  };
  const primary = club.identity.primaryColor;
  const capacity = venueEffects(club).capacity;

  let scene: React.ReactNode;
  if (area === 'hall') {
    const rows = Math.min(9, 2 + Math.round((capacity - 1000) / 220));
    const back = Array.from({ length: rows }, (_, i) => i);
    const front = back.slice(0, Math.max(1, Math.floor(rows / 3)));
    const wall = 9 + level;
    const hx = 25 + rows * 0.8;
    const hz = 15 + rows * 0.8;
    const floorColor = ['#3473ad', '#2f7fc4', '#1d8fd6', '#152a3d'][tier('floor')]!;
    scene = (
      <>
        {/* Back walls and support wing (changing rooms, recovery, gym, hospitality upstairs) */}
        <Quad points={[[-hx, 0, -hz], [hx, 0, -hz], [hx, wall, -hz], [-hx, wall, -hz]]} fill="#64748b" opacity={0.45} />
        <Quad points={[[-hx, 0, -hz], [-hx, 0, hz], [-hx, wall, hz], [-hx, wall, -hz]]} fill="#475569" opacity={0.5} />
        <Box x={-hx} z={-hz - 11} w={hx * 2} d={11} h={0.4} color="#94a3b8" />
        {supportRooms(hx, tier).map((room) => {
          const z = -hz - 10;
          if (!cutaway) {
            const h = room.part === 'hospitality' && tier(room.part) ? 6 : 3;
            return <Box key={room.part} x={room.x} z={z} w={room.w} d={room.d} h={h} color={room.color} />;
          }
          return (
            <g key={room.part}>
              <Box x={room.x} z={z} w={room.w} d={room.d} y={0.4} h={0.1} color={room.color} />
              <Box x={room.x} z={z} w={room.w} d={0.3} y={0.4} h={2} color={room.color} />
              <Box x={room.x} z={z} w={0.3} d={room.d} y={0.4} h={2} color={room.color} />
              {room.furniture.map((f, i) => (
                <Box key={i} x={room.x + f.x} z={z + f.z} w={f.w} d={f.d} y={0.5} h={f.h} color={f.color} />
              ))}
            </g>
          );
        })}
        <Quad points={[[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz]]} fill="#8b8f94" />
        <Quad points={[[-24, 0.02, -14], [24, 0.02, -14], [24, 0.02, 14], [-24, 0.02, 14]]} fill="#27496b" />
        <Quad points={[[-20, 0.04, -10], [20, 0.04, -10], [20, 0.04, 10], [-20, 0.04, 10]]} fill={floorColor} />
        <CourtLines />
        {back.map((r) => (
          <g key={`b${r}`}>
            <Box x={-22} z={-15 - r * 0.8} w={44} d={0.8} h={0.7 + r * 0.45} color="#a8a29e" />
            <Box x={-21.5} z={-15 - r * 0.8 + 0.15} w={43} d={0.4} y={0.7 + r * 0.45} h={0.45} color={primary} />
            <Box x={-25 - r * 0.8} z={-13} w={0.8} d={26} h={0.7 + r * 0.45} color="#a8a29e" />
            <Box x={-25 - r * 0.8 + 0.15} z={-12.5} w={0.4} d={25} y={0.7 + r * 0.45} h={0.45} color={primary} />
          </g>
        ))}
        <Korf x={-13.33} z={0} />
        <Korf x={13.33} z={0} />
        {front.map((r) => (
          <g key={`f${r}`}>
            <Box x={-22} z={14.2 + r * 0.8} w={44} d={0.8} h={0.5 + r * 0.4} color="#a8a29e" opacity={0.85} />
            <Box x={24.2 + r * 0.8} z={-13} w={0.8} d={26} h={0.5 + r * 0.4} color="#a8a29e" opacity={0.85} />
          </g>
        ))}
        {/* Roof edge */}
        {!cutaway && (
          <>
        <Line from={[-hx, wall, -hz]} to={[hx, wall, -hz]} color={tier('roof') ? '#e2e8f0' : '#64748b'} width={0.4 + tier('roof') * 0.35} />
        <Line from={[-hx, wall, -hz]} to={[-hx, wall, hz]} color={tier('roof') ? '#e2e8f0' : '#64748b'} width={0.4 + tier('roof') * 0.35} />
          </>
        )}
        <Hotspot label={`Hall level ${level}`} icon="⭐" anchor={[hx, 3, hz]} built selected={selected === 'level'} onSelect={() => onSelect('level')} />
        {spot('stands', [-25 - rows * 0.4, 2 + rows * 0.45, 6])}
        {spot('roof', [-hx, wall + 1.5, -hz])}
        {spot('lights', [-8, wall - 0.5, -6], (
          <g>
            {[-14, -5, 4, 13].map((x) => (
              <Box key={x} x={x} z={-7} w={3} d={1} y={wall - 2} h={0.4} color={tier('lights') > 0 ? '#fde68a' : '#64748b'} opacity={0.5 + tier('lights') * 0.16} />
            ))}
          </g>
        ))}
        {spot('scoreboard', [0, wall - 0.5, 0], (
          <g>
            <Box x={-1 - tier('scoreboard') * 0.4} z={-1} w={2 + tier('scoreboard') * 0.8} d={2} y={wall - 4} h={1.4 + tier('scoreboard') * 0.4} color={tier('scoreboard') ? '#1d4ed8' : '#1f2937'} />
          </g>
        ))}
        {spot('floor', [8, 0.5, 7])}
        {spot('recovery', [-hx + 8, 5, -hz - 6])}
        {spot('gym', [-hx + 22, 5, -hz - 6])}
        {spot('hospitality', [12, 8, -hz - 6])}
        {spot('changingRooms', [23, 4.5, -hz - 6])}
        {spot('access', [hx + 3, 2, 4], (
          <g>
            <Quad points={[[hx + 0.5, 0, -10], [hx + 7, 0, -10], [hx + 7, 0, 12], [hx + 0.5, 0, 12]]} fill="#3f3f46" />
            {Array.from({ length: tier('access') * 3 }, (_, i) => (
              <Box key={i} x={hx + 1.5 + (i % 2) * 3} z={-9 + Math.floor(i / 2) * 3.6} w={2} d={2.6} h={1} color={i % 3 ? '#cbd5e1' : primary} />
            ))}
          </g>
        ))}
      </>
    );
  } else if (area === 'field') {
    const owned = venue.fieldTenure !== 'rental';
    const grass = tier('surface') >= 2 ? '#2f9e44' : tier('surface') === 1 ? '#3f8f4a' : venue.fieldCondition < 55 ? '#8a7b4f' : '#5a8a46';
    scene = (
      <>
        <Box x={-28} z={-19} w={56} d={38} y={-1.2} h={1.2} color="#6b5a43" />
        <Quad points={[[-24, 0.02, -14], [24, 0.02, -14], [24, 0.02, 14], [-24, 0.02, 14]]} fill={grass} />
        <CourtLines />
        {[-12, -4, 4, 12].slice(0, tier('drainage') + 1).map((x) => (
          <Line key={x} from={[x, 0.06, -13]} to={[x, 0.06, 13]} color={tier('drainage') ? '#38bdf8' : '#3f3f46'} dash="0.6 0.8" width={tier('drainage') ? 0.22 : 0} />
        ))}
        {!owned && <Line from={[-28, 1, 19]} to={[28, 1, 19]} color="#f97316" width={0.4} dash="2 1.4" />}
        <Korf x={-13.33} z={0} tier={tier('korfs')} />
        <Korf x={13.33} z={0} tier={tier('korfs')} />
        {tier('floodlights') > 0 &&
          [[-25, -16], [25, -16], [-25, 16], [25, 16]].slice(0, 1 + tier('floodlights')).map(([x, z]) => (
            <g key={`${x}${z}`}>
              <Line from={[x!, 0, z!]} to={[x!, 13, z!]} color="#94a3b8" width={0.45} />
              <Box x={x! - 1} z={z! - 1} w={2} d={2} y={13} h={0.8} color="#fde68a" />
            </g>
          ))}
        {Array.from({ length: tier('fieldStand') * 2 }, (_, r) => (
          <Box key={r} x={-16} z={-16 - r * 0.9} w={32} d={0.9} h={0.6 + r * 0.55} color={r % 2 ? primary : '#a8a29e'} />
        ))}
        {weather !== 'dry' &&
          Array.from({ length: 26 }, (_, i) => (
            <Line
              key={i}
              from={[-24 + ((i * 17) % 48), 14, -14 + ((i * 11) % 28)]}
              to={[-24.6 + ((i * 17) % 48), weather === 'rain' ? 11.5 : 13.6, -14 + ((i * 11) % 28)]}
              color={weather === 'rain' ? '#7dd3fc' : '#e2e8f0'}
              width={0.18}
            />
          ))}
        {spot('surface', [-7, 0.5, 8])}
        {spot('drainage', [8, 0.5, 8])}
        {spot('floodlights', [25, 15, -16])}
        {spot('korfs', [13.33, 6, 0])}
        {spot('fieldStand', [0, 5, -18])}
        {spot('fieldChanging', [-19, 4, 17], (
          <Box x={-24} z={15} w={10} d={4} h={tier('fieldChanging') ? 1.5 + tier('fieldChanging') : 0.2} color={tier('fieldChanging') ? '#a78bfa' : '#64748b'} />
        ))}
        {spot('storage', [19, 3, 17], (
          <Box x={16} z={15} w={3 + tier('storage') * 2} d={3} h={tier('storage') ? 2.4 : 0.2} color={tier('storage') ? '#b45309' : '#64748b'} />
        ))}
      </>
    );
  } else {
    const built = (id: VenuePartId) => tier(id) > 0;
    const block = (id: VenuePartId, x: number, z: number, w: number, d: number, h: number, color: string) =>
      built(id) ? (
        <Box x={x} z={z} w={w} d={d} h={h + tier(id)} color={color} />
      ) : (
        <Quad points={[[x, 0, z], [x + w, 0, z], [x + w, 0, z + d], [x, 0, z + d]]} fill="rgba(148,163,184,0.12)" stroke="#94a3b8" dash="1 0.8" />
      );
    scene = (
      <>
        <Box x={-48} z={-36} w={96} d={72} y={-1.2} h={1.2} color="#4d6b45" />
        {/* Main hall with support wing */}
        <Box x={-18} z={-18} w={36} d={24} h={7 + level} color="#cbd5e1" />
        <Box x={-18} z={-26} w={36} d={8} h={5} color="#94a3b8" />
        {built('solar') &&
          Array.from({ length: 2 + tier('solar') * 2 }, (_, i) => (
            <Box key={i} x={-16} z={-16 + i * 3.4} w={32} d={2} y={7 + level} h={0.25} color="#1e293b" />
          ))}
        {spot('solar', [-10, 9 + level, -8])}
        {spot('trainingHall', [31, 12, -8], block('trainingHall', 22, -18, 20, 20, 5, '#60a5fa'))}
        {spot('physioCentre', [-31, 10, -18], block('physioCentre', -40, -26, 18, 16, 3, '#2dd4bf'))}
        {spot('skyboxes', [14, 12 + level, 2], built('skyboxes') ? <Box x={10} z={-16} w={8} d={20} y={7 + level} h={1.5 + tier('skyboxes')} color={primary} /> : null)}
        {spot('mediaLab', [-33, 9, 0], block('mediaLab', -40, -6, 14, 12, 2.5, '#c084fc'))}
        {spot('extraFields', [12, 2, 22], (
          <g>
            {[-34, -6, 22].slice(0, 1 + tier('extraFields')).map((x) => (
              <Quad key={x} points={[[x, 0.05, 14], [x + 24, 0.05, 14], [x + 24, 0.05, 30], [x, 0.05, 30]]} fill="#2f9e44" stroke={LINE} />
            ))}
          </g>
        ))}
        <Hotspot label={`Hall level ${level}`} icon="⭐" anchor={[0, 11 + level, -4]} built selected={selected === 'level'} onSelect={() => onSelect('level')} />
      </>
    );
  }

  const viewBox = area === 'campus' ? '-76 -52 152 100' : area === 'field' ? '-44 -34 88 62' : '-56 -48 112 80';
  return (
    <svg viewBox={viewBox} className="h-full w-full" role="group" aria-label={`Isometric view of the ${area}. Every upgrade is also listed below.`}>
      {scene}
    </svg>
  );
}
