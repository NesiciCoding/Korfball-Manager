import { useEffect, useRef, useState } from 'react';
import { homeCrowd, partTier, venueEffects, venueName } from '../../engine';
import type { Club, MatchEvent, MatchFrame } from '../../engine';
import type { createLiveScene, MatchCamera } from './scene';

interface Match3DProps {
  frame: MatchFrame;
  events: MatchEvent[];
  /** Real time between two frames, to pace the animation. */
  tickMs: number;
  homeClub: Club;
  awayClub: Club;
  lowQuality: boolean;
  camera: MatchCamera;
  /** Called when the 3D code cannot start, so the 2D view can take over. */
  onFail: () => void;
}

export function Match3D({ frame, events, tickMs, homeClub, awayClub, lowQuality, camera, onFail }: Match3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createLiveScene> | null>(null);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void import('./scene')
      .then(({ createLiveScene }) => {
        if (cancelled || !host.current) return;
        const styles = getComputedStyle(document.documentElement);
        scene.current = createLiveScene(host.current, lowQuality, {
          homeColor: homeClub.identity.primaryColor,
          homeSecondary: homeClub.identity.secondaryColor,
          awayColor: awayClub.identity.primaryColor,
          awaySecondary: awayClub.identity.secondaryColor,
          femaleColor: styles.getPropertyValue('--km-female').trim() || '#f472b6',
          maleColor: styles.getPropertyValue('--km-male').trim() || '#38bdf8',
          players: new Map([...homeClub.roster, ...awayClub.roster].map((p) => [p.id, p])),
          hall: {
            name: venueName(homeClub),
            color: homeClub.identity.primaryColor,
            homeCode: homeClub.identity.code,
            awayCode: awayClub.identity.code,
            level: homeClub.facilityLevel ?? 1,
            capacity: venueEffects(homeClub).capacity,
            attendance: homeCrowd(homeClub),
            floorTier: partTier(homeClub, 'floor'),
            lightsTier: partTier(homeClub, 'lights'),
            scoreboardTier: partTier(homeClub, 'scoreboard'),
            hospitalityTier: partTier(homeClub, 'hospitality'),
          },
        });
        setReady((n) => n + 1);
      })
      .catch(onFail);
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
    };
    // Rosters, colours and the hall do not change during a match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeClub.id, awayClub.id, lowQuality]);

  useEffect(() => scene.current?.update(frame, events, tickMs), [frame, events, tickMs, ready]);
  useEffect(() => scene.current?.setCamera(camera), [camera, ready]);

  return (
    <div
      ref={host}
      className="aspect-[100/58] min-h-60 w-full min-w-0 overflow-hidden rounded-lg"
      role="img"
      aria-label={`3D view of the match, ${homeClub.name} ${frame.homeGoals}, ${awayClub.name} ${frame.awayGoals}`}
    />
  );
}
