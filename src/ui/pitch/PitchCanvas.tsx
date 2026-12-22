import { useEffect, useRef } from 'react';
import { COURT, homeCrowd, KORF_POSITIONS, venueEffects } from '../../engine';
import type { Club, MatchFrame, Player } from '../../engine';

interface PitchCanvasProps {
  frame: MatchFrame;
  homeClub: Club;
  awayClub: Club;
  showGenderSymbols: boolean;
  /** Optional court flash event for goal/defended shot visual polish. */
  flashKind?: 'goal_home' | 'goal_away' | 'defended' | 'vak_swap' | null;
}

/**
 * Horizontal 40x20m Polished Indoor Taraflex Korfball Court Renderer.
 * Includes stylized broadcast details: hall surround, bench strips, active-zone
 * spotlight, drop-shadowed jersey tokens, accessible gender markers, shot/pass arcs,
 * and crisp IKF markings.
 */
export function PitchCanvas({
  frame,
  homeClub,
  awayClub,
  showGenderSymbols,
  flashKind,
}: PitchCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssWidth = canvas.clientWidth || 860;
    const cssHeight = Math.round(cssWidth * 0.52);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const styles = getComputedStyle(document.documentElement);
    const surroundCol = styles.getPropertyValue('--km-court-surround').trim() || '#2b231d';
    const floorCol = styles.getPropertyValue('--km-court-floor').trim() || '#1d4e89';
    const activeFloorCol = styles.getPropertyValue('--km-court-floor-active').trim() || '#2563a8';
    const lineCol = styles.getPropertyValue('--km-court-line').trim() || 'rgba(255,255,255,0.92)';
    const femaleCol = styles.getPropertyValue('--km-female').trim() || '#f472b6';
    const maleCol = styles.getPropertyValue('--km-male').trim() || '#38bdf8';

    // Outer arena surround padding (meters mapped cleanly).
    const padX = cssWidth * 0.045;
    const padTop = cssHeight * 0.13;
    const padBottom = cssHeight * 0.11;
    const courtW = cssWidth - padX * 2;
    const courtH = cssHeight - padTop - padBottom;
    const sx = (mx: number) => padX + (mx / COURT.LENGTH) * courtW;
    const sy = (my: number) => padTop + (my / COURT.WIDTH) * courtH;
    const scaleM = courtW / COURT.LENGTH;

    // Build player lookup for shirt numbers & gender.
    const pInfo = new Map<string, { player: Player; num: number }>();
    homeClub.roster.forEach((p, idx) => pInfo.set(p.id, { player: p, num: idx + 1 }));
    awayClub.roster.forEach((p, idx) => pInfo.set(p.id, { player: p, num: idx + 1 }));

    // 1. Arena surround (warm oak/hall apron).
    ctx.fillStyle = surroundCol;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    // Subtle sideline wooden planking lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let y = 0; y < cssHeight; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cssWidth, y);
      ctx.stroke();
    }

    // Home hall: a stand with the crowd, more rows and banners as the hall grows.
    const hallLevel = homeClub.facilityLevel ?? 1;
    const seats = venueEffects(homeClub).capacity;
    const share = Math.min(1, homeCrowd(homeClub) / seats);
    const rows = Math.min(5, 1 + hallLevel);
    const rowH = (padTop * 0.82) / rows;
    const tones = [homeClub.identity.primaryColor, '#e5e7eb', homeClub.identity.primaryColor, '#64748b'];
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = r % 2 ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(padX, r * rowH, courtW, rowH);
      for (let i = 0; i < Math.floor(courtW / 9); i++) {
        if (((i * 37 + r * 101) % 100) / 100 >= share) continue;
        ctx.fillStyle = tones[(i + r) % tones.length]!;
        ctx.beginPath();
        ctx.arc(padX + 5 + i * 9, r * rowH + rowH / 2, Math.min(3, rowH * 0.42), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Roof edge, hall banner and scoreboard.
    ctx.fillStyle = (homeClub.venue?.parts.roof ?? 0) > 0 ? '#e2e8f0' : '#57534e';
    ctx.fillRect(0, 0, cssWidth, 2 + (homeClub.venue?.parts.roof ?? 0));
    ctx.fillStyle = homeClub.identity.primaryColor;
    ctx.fillRect(padX, padTop * 0.84, courtW, padTop * 0.12);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(cssWidth / 2 - 46, 3, 92, padTop * 0.55);
    ctx.fillStyle = '#fde047';
    ctx.font = `800 ${Math.max(9, Math.round(padTop * 0.32))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${frame.homeGoals} - ${frame.awayGoals}`, cssWidth / 2, 3 + padTop * 0.28);

    // 2. Team bench strips along bottom apron.
    const benchH = Math.max(10, padBottom * 0.42);
    const benchY = padTop + courtH + padBottom * 0.34;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(sx(3), benchY, 10 * scaleM, benchH);
    ctx.fillRect(sx(27), benchY, 10 * scaleM, benchH);
    ctx.fillStyle = homeClub.identity.primaryColor;
    ctx.fillRect(sx(3), benchY, 4, benchH);
    ctx.fillStyle = awayClub.identity.primaryColor;
    ctx.fillRect(sx(37) - 4, benchY, 4, benchH);

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = `700 ${Math.max(8, Math.round(scaleM * 0.48))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${homeClub.identity.code} BENCH`, sx(3.5), benchY + benchH / 2);
    ctx.textAlign = 'right';
    ctx.fillText(`${awayClub.identity.code} BENCH`, sx(36.5), benchY + benchH / 2);

    // 3. Drop shadow under taraflex court slab.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(padX + 2, padTop + 4, courtW, courtH);

    // 4. Taraflex left & right zones (spotlight active attack zone!).
    ctx.fillStyle = frame.activeZone === 'left' ? activeFloorCol : floorCol;
    ctx.fillRect(sx(0), sy(0), courtW / 2, courtH);
    ctx.fillStyle = frame.activeZone === 'right' ? activeFloorCol : floorCol;
    ctx.fillRect(sx(20), sy(0), courtW / 2, courtH);

    // Broadcast overhead sheen gradient.
    const sheen = ctx.createRadialGradient(
      sx(frame.activeZone === 'left' ? 10 : 30),
      sy(10),
      10,
      sx(frame.activeZone === 'left' ? 10 : 30),
      sy(10),
      courtW * 0.42,
    );
    sheen.addColorStop(0, 'rgba(255,255,255,0.11)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = sheen;
    ctx.fillRect(sx(0), sy(0), courtW, courtH);

    // Hall lighting: the court gets brighter with the hall level and the lights upgrade.
    const dim = Math.max(0, 0.2 - 0.04 * ((homeClub.facilityLevel ?? 1) - 1) - 0.04 * (homeClub.venue?.parts.lights ?? 0));
    ctx.fillStyle = `rgba(0,0,0,${dim})`;
    ctx.fillRect(sx(0), sy(0), courtW, courtH);

    // Subtle flash tint on goals / vak swaps / defended shots.
    if (flashKind === 'goal_home' || flashKind === 'goal_away') {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
      ctx.fillRect(sx(0), sy(0), courtW, courtH);
    } else if (flashKind === 'vak_swap') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.15)';
      ctx.fillRect(sx(0), sy(0), courtW, courtH);
    } else if (flashKind === 'defended') {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
      ctx.fillRect(sx(0), sy(0), courtW, courtH);
    }

    // 5. Crisp IKF court markings.
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = Math.max(1.5, scaleM * 0.08);
    ctx.strokeRect(sx(0), sy(0), courtW, courtH);

    // Center dividing line.
    ctx.beginPath();
    ctx.moveTo(sx(COURT.CENTER_X), sy(0));
    ctx.lineTo(sx(COURT.CENTER_X), sy(COURT.WIDTH));
    ctx.stroke();

    // Subtle center circle & 2.5m penalty / free-pass zones around both korfs.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(sx(COURT.CENTER_X), sy(COURT.CENTER_Y), 1.6 * scaleM, 0, Math.PI * 2);
    ctx.stroke();

    for (const side of ['left', 'right'] as const) {
      const k = KORF_POSITIONS[side];
      const kx = sx(k.x);
      const ky = sy(k.y);

      // 2.5m penalty area: a pill (stadium) around the post, the penalty spot and the line between them.
      const dir = side === 'left' ? 1 : -1;
      const pillR = COURT.PENALTY_DISTANCE * scaleM;
      const pillA = sx(k.x);
      const pillB = sx(k.x + dir * COURT.PENALTY_DISTANCE);
      const pillLeft = Math.min(pillA, pillB);
      const pillRight = Math.max(pillA, pillB);
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = Math.max(1.2, scaleM * 0.06);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.moveTo(pillLeft, ky - pillR);
      ctx.lineTo(pillRight, ky - pillR);
      ctx.arc(pillRight, ky, pillR, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(pillLeft, ky + pillR);
      ctx.arc(pillLeft, ky, pillR, Math.PI / 2, Math.PI * 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 2.5m free-pass area: a full circle centred on the penalty spot. Its front half meets the
      // pill cap, and its back half shows as a semi-circle inside the pill, through the post side.
      const spotX = sx(k.x + dir * COURT.PENALTY_DISTANCE);
      const freePassR = COURT.FREE_PASS_RADIUS * scaleM;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = Math.max(1.1, scaleM * 0.05);
      ctx.beginPath();
      ctx.arc(spotX, ky, freePassR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Penalty spot (2.5m facing center).
      ctx.fillStyle = lineCol;
      ctx.beginPath();
      ctx.arc(spotX, ky, Math.max(2, scaleM * 0.14), 0, Math.PI * 2);
      ctx.fill();

      // Korf post shadow + bright yellow/amber IKF basket rim.
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.arc(kx + 2, ky + 3, Math.max(5.5, scaleM * 0.38), 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#facc15';
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.lineWidth = Math.max(2.2, scaleM * 0.15);
      ctx.beginPath();
      ctx.arc(kx, ky, Math.max(5.5, scaleM * 0.36), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner post cap.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(kx, ky, Math.max(1.8, scaleM * 0.11), 0, Math.PI * 2);
      ctx.fill();
    }

    // Active zone subtle label.
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.font = `800 ${Math.max(10, Math.round(scaleM * 0.85))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(
      frame.attackingTeam === 'home' ? `${homeClub.identity.code} ATTACK` : `${awayClub.identity.code} ATTACK`,
      sx(frame.activeZone === 'left' ? 10 : 30),
      sy(1.9),
    );

    // 6. Ball flight trail (pass / shot arc).
    if (frame.ball.flight) {
      const f = frame.ball.flight;
      ctx.save();
      ctx.strokeStyle = f.type === 'shot' ? '#fde047' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = f.type === 'shot' ? 2.4 : 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(sx(f.fromX), sy(f.fromY));
      ctx.lineTo(sx(f.toX), sy(f.toY));
      ctx.stroke();
      ctx.restore();
    }

    // 7. Player tokens (16 on court).
    const tokenR = Math.max(7.5, scaleM * 0.62);
    for (const p of frame.players) {
      const club = p.team === 'home' ? homeClub : awayClub;
      const meta = pInfo.get(p.id);
      const isHolder = frame.ball.holderId === p.id;
      const px = sx(p.x);
      const py = sy(p.y);

      // Soft ground drop shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(px + 1, py + 3, tokenR * 0.95, tokenR * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ball-holder pulsing ring.
      if (isHolder) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(px, py, tokenR + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Main jersey circle.
      ctx.fillStyle = club.identity.primaryColor;
      ctx.beginPath();
      ctx.arc(px, py, tokenR, 0, Math.PI * 2);
      ctx.fill();

      // Outer border ring colored by gender (accessible cue!).
      ctx.strokeStyle = meta?.player.gender === 'F' ? femaleCol : maleCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, tokenR, 0, Math.PI * 2);
      ctx.stroke();

      // Shirt number inside token.
      ctx.fillStyle = club.identity.secondaryColor;
      ctx.font = `800 ${Math.max(8, Math.round(tokenR * 0.9))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(meta?.num ?? ''), px, py + 0.5);

      // Tiny optional gender symbol badge on top-right corner of token.
      if (showGenderSymbols && meta) {
        const bx = px + tokenR * 0.72;
        const by = py - tokenR * 0.72;
        ctx.fillStyle = meta.player.gender === 'F' ? femaleCol : maleCol;
        ctx.beginPath();
        ctx.arc(bx, by, Math.max(3, tokenR * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }

      // Tiny fatigue bar below token when below 65%.
      if (p.stamina < 65) {
        const barW = tokenR * 1.6;
        const barH = 2.5;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(px - barW / 2, py + tokenR + 3, barW, barH);
        ctx.fillStyle = p.stamina < 38 ? '#ef4444' : '#f59e0b';
        ctx.fillRect(px - barW / 2, py + tokenR + 3, barW * (p.stamina / 100), barH);
      }
    }

    // 7b. Timeout stoppage overlay (clock is frozen for 1 minute).
    if (frame.phase === 'timeout') {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.fillRect(padX, padTop, courtW, courtH);
      ctx.fillStyle = '#fde047';
      ctx.font = `900 ${Math.max(14, Math.round(scaleM * 1.4))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const secs = Math.max(0, Math.round(frame.timeoutRemaining));
      const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      ctx.fillText(`TIMEOUT  ${clock}`, sx(COURT.CENTER_X), sy(COURT.CENTER_Y));
    }

    // 8. Ball (bright orange/yellow korfball with slight arc elevation on shots).
    const bx = sx(frame.ball.x);
    const arcLift =
      frame.ball.flight && frame.ball.flight.type === 'shot'
        ? Math.sin(frame.ball.flight.progress * Math.PI) * 14
        : 0;
    const by = sy(frame.ball.y) - arcLift;

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(bx, sy(frame.ball.y) + 2, 4.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(4.5, scaleM * 0.25), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [frame, homeClub, awayClub, showGenderSymbols, flashKind]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`Live 40 by 20 meter korfball court. Score ${homeClub.name} ${frame.homeGoals}, ${awayClub.name} ${frame.awayGoals}. Shot clock ${frame.shotClock} seconds.`}
      className="block w-full rounded-lg border shadow-md"
      style={{ borderColor: 'var(--km-border)', aspectRatio: '2 / 1.04' }}
    />
  );
}
