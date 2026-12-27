import React, { useEffect, useRef } from 'react';
import { CustomTrack, TrackObstacle } from '../game/racingLogic';

export interface CompetitorCar {
  id: string;
  name: string;
  color: string;
  progress: number; // 0 to 1
  lane: number;     // -1 to 1
  speedKmH: number;
  nitroActive: boolean;
}

interface RaceCanvasProps {
  track: CustomTrack;
  playerProgress: number;
  playerLane: number;
  playerSpeedKmH: number;
  nitroActive: boolean;
  penaltyActive: boolean;
  competitors: CompetitorCar[];
}

export const RaceCanvas: React.FC<RaceCanvasProps> = ({
  track,
  playerProgress,
  playerLane,
  playerSpeedKmH,
  nitroActive,
  penaltyActive,
  competitors,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Store latest props in refs to decouple 60FPS render loop from React state re-renders
  const stateRef = useRef({
    track,
    playerProgress,
    playerLane,
    playerSpeedKmH,
    nitroActive,
    penaltyActive,
    competitors,
  });

  useEffect(() => {
    stateRef.current = {
      track,
      playerProgress,
      playerLane,
      playerSpeedKmH,
      nitroActive,
      penaltyActive,
      competitors,
    };
  }, [track, playerProgress, playerLane, playerSpeedKmH, nitroActive, penaltyActive, competitors]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let lastTime = performance.now();
    let roadOffset = 0;
    let cameraShake = 0;

    // Particle pool for tire smoke and nitro flames
    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      color: string;
      life: number;
    }
    const particles: Particle[] = [];

    const handleResize = () => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
    };

    handleResize();
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(canvas);

    const render = (now: number) => {
      animId = requestAnimationFrame(render);
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      const {
        track: currentTrack,
        playerProgress: prog,
        playerLane: lane,
        playerSpeedKmH: speed,
        nitroActive: isNitro,
        penaltyActive: isPenalty,
        competitors: rivals,
      } = stateRef.current;

      const w = canvas.width;
      const h = canvas.height;
      if (w === 0 || h === 0) return;

      roadOffset += (speed * 0.4) * dt;

      // Camera shake when nitro is active or high speed
      if (isNitro) {
        cameraShake = Math.min(cameraShake + 6 * dt, 4);
      } else if (speed > 180) {
        cameraShake = Math.min(cameraShake + 2 * dt, 2);
      } else {
        cameraShake = Math.max(0, cameraShake - 8 * dt);
      }

      const shakeX = (Math.random() - 0.5) * cameraShake;
      const shakeY = (Math.random() - 0.5) * cameraShake;

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // 1. SKY & HORIZON BACKGROUND
      const horizonY = h * 0.44;
      const theme = currentTrack.theme;

      // Draw atmospheric sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      if (theme === 'cyber_neon') {
        skyGrad.addColorStop(0, '#060714');
        skyGrad.addColorStop(0.5, '#120d2a');
        skyGrad.addColorStop(1, '#2c0b47');
      } else if (theme === 'sunset_strip') {
        skyGrad.addColorStop(0, '#100524');
        skyGrad.addColorStop(0.4, '#4a154b');
        skyGrad.addColorStop(0.7, '#a32b68');
        skyGrad.addColorStop(1, '#ff6a00');
      } else if (theme === 'tokyo_midnight') {
        skyGrad.addColorStop(0, '#020308');
        skyGrad.addColorStop(0.6, '#0b162c');
        skyGrad.addColorStop(1, '#0e2b45');
      } else {
        // desert run
        skyGrad.addColorStop(0, '#1a0d24');
        skyGrad.addColorStop(0.6, '#4d1e2e');
        skyGrad.addColorStop(1, '#c0502a');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, horizonY);

      // Neon Sun / Moon
      const sunCenterX = w * 0.5;
      const sunCenterY = horizonY - h * 0.08;
      const sunRadius = Math.min(w, h) * 0.16;

      const sunGrad = ctx.createLinearGradient(0, sunCenterY - sunRadius, 0, sunCenterY + sunRadius);
      sunGrad.addColorStop(0, '#ffe600');
      sunGrad.addColorStop(0.4, '#ff007f');
      sunGrad.addColorStop(1, '#9b00e8');

      ctx.save();
      ctx.beginPath();
      ctx.arc(sunCenterX, sunCenterY, sunRadius, 0, Math.PI * 2);
      ctx.fillStyle = sunGrad;
      ctx.shadowColor = '#ff007f';
      ctx.shadowBlur = 30;
      ctx.fill();
      ctx.restore();

      // Synthwave sun horizontal blind stripes
      ctx.fillStyle = skyGrad;
      for (let i = 0; i < 7; i++) {
        const stripeY = sunCenterY + (i / 7) * sunRadius;
        const stripeH = 2 + i * 1.5;
        ctx.fillRect(sunCenterX - sunRadius, stripeY, sunRadius * 2, stripeH);
      }

      // Parallax City Skyline / Mountains
      ctx.fillStyle = '#090818';
      const skylineBldCount = 20;
      const bldWidth = w / skylineBldCount;
      for (let i = 0; i < skylineBldCount; i++) {
        // Deterministic pseudo-random heights
        const seed = Math.sin(i * 12.9898 + 78.233);
        const bldHeight = 25 + Math.abs(seed) * (h * 0.14);
        const bldX = i * bldWidth;
        const bldY = horizonY - bldHeight;
        ctx.fillRect(bldX, bldY, bldWidth + 1, bldHeight);

        // Windows glow
        if (i % 2 === 0) {
          ctx.fillStyle = i % 4 === 0 ? '#00f3ff' : '#ff007f';
          ctx.fillRect(bldX + bldWidth * 0.3, bldY + 6, bldWidth * 0.4, 3);
          ctx.fillStyle = '#090818';
        }
      }

      // 2. PSEUDO-3D OUTRUN ROAD RENDERING
      const groundH = h - horizonY;
      const segments = 120;

      // Calculate track curvature for current position
      const curveIndex = Math.floor(prog * (currentTrack.roadCurvePoints.length - 1));
      const currentCurve = currentTrack.roadCurvePoints[curveIndex] || 0;
      const nextCurve = currentTrack.roadCurvePoints[curveIndex + 1] || 0;
      const curveLerp = (prog * (currentTrack.roadCurvePoints.length - 1)) % 1;
      const trackCurvature = currentCurve + (nextCurve - currentCurve) * curveLerp;

      for (let i = segments - 1; i >= 0; i--) {
        const p1 = i / segments;
        const p2 = (i + 1) / segments;

        // Exponential depth projection for 3D feel
        const y1 = horizonY + Math.pow(p1, 2.2) * groundH;
        const y2 = horizonY + Math.pow(p2, 2.2) * groundH;

        // Road width scales with perspective
        const roadW1 = w * 0.08 + Math.pow(p1, 2.2) * (w * 0.82);
        const roadW2 = w * 0.08 + Math.pow(p2, 2.2) * (w * 0.82);

        // Curvature offset curve
        const curveOffset1 = (1 - p1) * (1 - p1) * trackCurvature * w * 0.28;
        const curveOffset2 = (1 - p2) * (1 - p2) * trackCurvature * w * 0.28;

        const centerX1 = w * 0.5 + curveOffset1;
        const centerX2 = w * 0.5 + curveOffset2;

        // Stripe alternating logic based on roadOffset
        const segmentId = Math.floor(p1 * 60 + roadOffset);
        const isAlternate = segmentId % 2 === 0;

        // Grass / Verge
        ctx.fillStyle = isAlternate ? '#0d0d1e' : '#070712';
        ctx.fillRect(0, y1, w, y2 - y1 + 1);

        // Neon curb barriers
        const curbW1 = roadW1 * 0.08;
        const curbW2 = roadW2 * 0.08;

        ctx.fillStyle = isAlternate ? '#ff007f' : '#220033';
        // Left curb
        ctx.beginPath();
        ctx.moveTo(centerX1 - roadW1 * 0.5 - curbW1, y1);
        ctx.lineTo(centerX1 - roadW1 * 0.5, y1);
        ctx.lineTo(centerX2 - roadW2 * 0.5, y2);
        ctx.lineTo(centerX2 - roadW2 * 0.5 - curbW2, y2);
        ctx.fill();

        // Right curb
        ctx.beginPath();
        ctx.moveTo(centerX1 + roadW1 * 0.5, y1);
        ctx.lineTo(centerX1 + roadW1 * 0.5 + curbW1, y1);
        ctx.lineTo(centerX2 + roadW2 * 0.5 + curbW2, y2);
        ctx.lineTo(centerX2 + roadW2 * 0.5, y2);
        ctx.fill();

        // Asphalt road surface
        ctx.fillStyle = isAlternate ? '#1a1b28' : '#141520';
        ctx.beginPath();
        ctx.moveTo(centerX1 - roadW1 * 0.5, y1);
        ctx.lineTo(centerX1 + roadW1 * 0.5, y1);
        ctx.lineTo(centerX2 + roadW2 * 0.5, y2);
        ctx.lineTo(centerX2 - roadW2 * 0.5, y2);
        ctx.fill();

        // Lane divider dashed lines (3 lanes: 2 dividers)
        if (isAlternate) {
          ctx.fillStyle = '#00f3ff';
          const dividerW = Math.max(1.5, Math.pow(p1, 2) * 6);
          const laneOffset1 = roadW1 / 6;
          const laneOffset2 = roadW2 / 6;

          // Left divider
          ctx.fillRect(centerX1 - laneOffset1 - dividerW * 0.5, y1, dividerW, y2 - y1 + 1);
          // Right divider
          ctx.fillRect(centerX1 + laneOffset1 - dividerW * 0.5, y1, dividerW, y2 - y1 + 1);
        }

        // Check if Finish Line sits on this segment
        const distToFinish = 1.0 - prog;
        const finishP = 1 - distToFinish * 3; // within visible distance
        if (finishP >= p1 && finishP < p2 && distToFinish >= 0 && distToFinish < 0.35) {
          // Draw checkered finish line
          const checkCount = 12;
          const checkW = roadW1 / checkCount;
          for (let c = 0; c < checkCount; c++) {
            ctx.fillStyle = c % 2 === 0 ? '#ffffff' : '#000000';
            ctx.fillRect(centerX1 - roadW1 * 0.5 + c * checkW, y1, checkW, Math.max(4, y2 - y1 + 2));
          }
        }
      }

      // 3. TRACK OBSTACLES & POWER-UPS
      currentTrack.obstacles.forEach((obs: TrackObstacle) => {
        const relativeDist = obs.progress - prog;
        // Only render obstacles in front of player within viewing distance (0 to 0.3)
        if (relativeDist > 0 && relativeDist < 0.32) {
          const depthP = 1 - relativeDist / 0.32;
          const obsY = horizonY + Math.pow(depthP, 2.2) * groundH;
          const roadW = w * 0.08 + Math.pow(depthP, 2.2) * (w * 0.82);
          const curveOffset = (1 - depthP) * (1 - depthP) * trackCurvature * w * 0.28;
          const centerX = w * 0.5 + curveOffset;

          // Lane positions: -1 (left), 0 (center), 1 (right)
          const laneX = centerX + (obs.lane * (roadW / 3));
          const scale = Math.pow(depthP, 1.8);

          if (obs.type === 'boost_pad') {
            // Glowing cyan turbo chevron
            ctx.save();
            ctx.translate(laneX, obsY);
            ctx.scale(scale, scale);
            ctx.shadowColor = '#00f3ff';
            ctx.shadowBlur = 15;
            ctx.fillStyle = '#00f3ff';
            ctx.beginPath();
            ctx.moveTo(0, -25);
            ctx.lineTo(22, 10);
            ctx.lineTo(12, 10);
            ctx.lineTo(0, -6);
            ctx.lineTo(-12, 10);
            ctx.lineTo(-22, 10);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          } else if (obs.type === 'oil_slick') {
            // Dark slippery oil puddle with rainbow sheen
            ctx.save();
            ctx.translate(laneX, obsY);
            ctx.scale(scale, scale);
            ctx.beginPath();
            ctx.ellipse(0, 0, 30, 10, 0, 0, Math.PI * 2);
            ctx.fillStyle = '#0a0a0f';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#9d4edd';
            ctx.stroke();
            ctx.restore();
          } else if (obs.type === 'chicane') {
            // Red and white hazard barrier
            ctx.save();
            ctx.translate(laneX, obsY);
            ctx.scale(scale, scale);
            ctx.fillStyle = '#ff2a2a';
            ctx.fillRect(-20, -25, 40, 25);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-12, -25, 8, 25);
            ctx.fillRect(4, -25, 8, 25);
            ctx.strokeStyle = '#ffff00';
            ctx.lineWidth = 2;
            ctx.strokeRect(-20, -25, 40, 25);
            ctx.restore();
          } else if (obs.type === 'neon_gate') {
            // Overhead archway checkpoint
            ctx.save();
            ctx.translate(centerX, obsY);
            ctx.scale(scale, scale);
            ctx.strokeStyle = '#ff007f';
            ctx.lineWidth = 6;
            ctx.shadowColor = '#ff007f';
            ctx.shadowBlur = 20;
            ctx.strokeRect(-roadW * 0.45 / scale, -70, (roadW * 0.9) / scale, 70);
            ctx.fillStyle = '#ff007f';
            ctx.font = 'bold 12px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('SPEED ZONE', 0, -50);
            ctx.restore();
          }
        }
      });

      // 4. RIVAL / COMPETITOR CARS
      rivals.forEach((rival) => {
        const relativeDist = rival.progress - prog;
        // Render rivals in front (0 to 0.35) or slightly behind (-0.08 to 0)
        if (relativeDist > -0.06 && relativeDist < 0.35) {
          const depthP = Math.max(0.05, Math.min(1, 1 - relativeDist / 0.35));
          const rivalY = horizonY + Math.pow(depthP, 2.2) * groundH;
          const roadW = w * 0.08 + Math.pow(depthP, 2.2) * (w * 0.82);
          const curveOffset = (1 - depthP) * (1 - depthP) * trackCurvature * w * 0.28;
          const centerX = w * 0.5 + curveOffset;
          const rivalX = centerX + (rival.lane * (roadW / 3));
          const carScale = Math.pow(depthP, 1.8) * 0.75;

          ctx.save();
          ctx.translate(rivalX, rivalY);
          ctx.scale(carScale, carScale);

          // Name tag above car
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = '#000000';
          ctx.shadowBlur = 6;
          ctx.fillText(rival.name, 0, -50);

          // Car body
          ctx.fillStyle = rival.color;
          ctx.fillRect(-28, -25, 56, 32);
          // Wheels
          ctx.fillStyle = '#111';
          ctx.fillRect(-34, -18, 8, 24);
          ctx.fillRect(26, -18, 8, 24);
          // Taillights
          ctx.fillStyle = '#ff1111';
          ctx.shadowColor = '#ff1111';
          ctx.shadowBlur = 8;
          ctx.fillRect(-24, 0, 10, 5);
          ctx.fillRect(14, 0, 10, 5);

          // Nitro exhaust flame if active
          if (rival.nitroActive) {
            ctx.fillStyle = '#00f3ff';
            ctx.shadowColor = '#00f3ff';
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.moveTo(-19, 6);
            ctx.lineTo(-14, 25);
            ctx.lineTo(-9, 6);
            ctx.closePath();
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(9, 6);
            ctx.lineTo(14, 25);
            ctx.lineTo(19, 6);
            ctx.closePath();
            ctx.fill();
          }

          ctx.restore();
        }
      });

      // 5. PLAYER'S SUPERCAR (Bottom-Center Foreground)
      const playerScreenY = h * 0.86;
      const playerRoadW = w * 0.82;
      const playerCarX = w * 0.5 + (lane * (playerRoadW / 3.4));

      ctx.save();
      ctx.translate(playerCarX, playerScreenY);

      // Hit / Penalty Red flash
      if (isPenalty) {
        ctx.shadowColor = '#ff0033';
        ctx.shadowBlur = 25;
      }

      // Draw Main Supercar Body (Cockpit rear view)
      // Shadow
      ctx.beginPath();
      ctx.ellipse(0, 24, 60, 12, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fill();

      // Rear massive tires
      ctx.fillStyle = '#101118';
      ctx.fillRect(-54, -10, 18, 36);
      ctx.fillRect(36, -10, 18, 36);
      // Rims glow
      ctx.strokeStyle = isNitro ? '#00f3ff' : '#ff007f';
      ctx.lineWidth = 2;
      ctx.strokeRect(-53, -9, 16, 34);
      ctx.strokeRect(37, -9, 16, 34);

      // Cyber aerodynamic chassis
      ctx.fillStyle = '#151728';
      ctx.beginPath();
      ctx.moveTo(-42, 16);
      ctx.lineTo(-44, -18);
      ctx.lineTo(-28, -38);
      ctx.lineTo(28, -38);
      ctx.lineTo(44, -18);
      ctx.lineTo(42, 16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isNitro ? '#00f3ff' : '#ff007f';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Rear aerodynamic wing / spoiler
      ctx.fillStyle = '#ff007f';
      ctx.fillRect(-50, -42, 100, 7);
      ctx.fillStyle = '#00f3ff';
      ctx.fillRect(-48, -48, 8, 8);
      ctx.fillRect(40, -48, 8, 8);

      // Glass Canopy / Windshield
      ctx.fillStyle = '#0a1a2f';
      ctx.beginPath();
      ctx.moveTo(-22, -22);
      ctx.lineTo(-14, -36);
      ctx.lineTo(14, -36);
      ctx.lineTo(22, -22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#00f3ff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Rear LED light bar
      ctx.fillStyle = '#ff0055';
      ctx.shadowColor = '#ff0055';
      ctx.shadowBlur = 15;
      ctx.fillRect(-34, -2, 68, 5);

      // Dual Exhaust Pipes & Nitro Fire!
      ctx.fillStyle = '#333';
      ctx.fillRect(-22, 10, 10, 8);
      ctx.fillRect(12, 10, 10, 8);

      if (isNitro || speed > 160) {
        // Emit high-energy flame
        const flameLength = isNitro ? 35 + Math.random() * 20 : 15 + Math.random() * 10;
        const flameColor = isNitro ? '#00f3ff' : '#ff5500';

        ctx.fillStyle = flameColor;
        ctx.shadowColor = flameColor;
        ctx.shadowBlur = 20;

        // Left flame
        ctx.beginPath();
        ctx.moveTo(-22, 18);
        ctx.lineTo(-17, 18 + flameLength);
        ctx.lineTo(-12, 18);
        ctx.closePath();
        ctx.fill();

        // Right flame
        ctx.beginPath();
        ctx.moveTo(12, 18);
        ctx.lineTo(17, 18 + flameLength);
        ctx.lineTo(22, 18);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();

      // Spawn particles
      if (speed > 80 && Math.random() < 0.4) {
        particles.push({
          x: playerCarX + (Math.random() - 0.5) * 60,
          y: playerScreenY + 20,
          vx: (Math.random() - 0.5) * 40,
          vy: 80 + Math.random() * 60,
          size: 4 + Math.random() * 6,
          alpha: 0.6,
          color: isNitro ? '#00f3ff' : '#555566',
          life: 0.35,
        });
      }

      // 6. SPEED LINES AT HIGH SPEEDS
      if (speed > 130) {
        const lineCount = Math.floor((speed - 130) / 15);
        ctx.strokeStyle = isNitro ? 'rgba(0, 243, 255, 0.4)' : 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < lineCount; i++) {
          const sx = Math.random() * w;
          const sy = horizonY + Math.random() * (h - horizonY);
          const len = 30 + Math.random() * 60;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + (sx - w * 0.5) * 0.2, sy + len);
          ctx.stroke();
        }
      }

      // Update & render particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        p.alpha = Math.max(0, p.life / 0.35);

        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
    };
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0a0a14]">
      <canvas
        ref={canvasRef}
        data-testid="race-canvas"
        className="block h-full w-full select-none"
      />
    </div>
  );
};
