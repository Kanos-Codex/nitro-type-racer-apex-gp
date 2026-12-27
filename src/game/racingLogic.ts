/**
 * Pure racing and typing calculation rules, testable decoupled logic.
 */

export interface TrackObstacle {
  id: string;
  type: 'boost_pad' | 'oil_slick' | 'chicane' | 'neon_gate';
  progress: number; // 0.0 to 1.0 along the track length
  lane: number;     // -1 (left), 0 (center), 1 (right)
}

export interface CustomTrack {
  id: string;
  name: string;
  theme: 'cyber_neon' | 'sunset_strip' | 'tokyo_midnight' | 'desert_run';
  lengthMeters: number;
  roadCurvePoints: number[]; // Curvature per segment (-1.0 to 1.0)
  obstacles: TrackObstacle[];
  laps: number;
  description: string;
}

/**
 * Standard typing WPM: 5 characters equal 1 word.
 * Elapsed time in seconds.
 */
export function calculateWpm(typedCorrectChars: number, elapsedSeconds: number): number {
  if (elapsedSeconds <= 0.1 || typedCorrectChars <= 0) return 0;
  const words = typedCorrectChars / 5;
  const minutes = elapsedSeconds / 60;
  const wpm = Math.round(words / minutes);
  return Math.max(0, Math.min(300, wpm));
}

/**
 * Accuracy percentage (0 - 100%).
 */
export function calculateAccuracy(correctChars: number, totalKeystrokes: number): number {
  if (totalKeystrokes <= 0) return 100;
  const acc = (correctChars / totalKeystrokes) * 100;
  return Math.max(0, Math.min(100, Math.round(acc)));
}

/**
 * Calculates current vehicle speed in km/h based on typing WPM, nitro, and penalties.
 */
export function calculateSpeedKmH(
  wpm: number,
  nitroActive: boolean,
  penaltyActive: boolean,
  isRolling: boolean = true
): number {
  if (!isRolling) return 0;

  // Base idle speed when car is staged/ready: 25 km/h
  const baseSpeed = 25;
  // Scaled speed: each WPM adds ~1.75 km/h. At 100 WPM, speed is 200 km/h!
  let speed = baseSpeed + wpm * 1.8;

  // Apply Nitro multiplier (+35% speed boost or +65 km/h)
  if (nitroActive) {
    speed += 65;
  }

  // Apply Obstacle penalty (oil slick or chicane hit slows car by 40%)
  if (penaltyActive) {
    speed *= 0.6;
  }

  // Cap between 0 and 340 km/h
  return Math.max(0, Math.min(340, Math.round(speed)));
}

/**
 * Calculates car gear (1st to 6th) based on km/h speed.
 */
export function calculateGear(speedKmH: number): number {
  if (speedKmH < 45) return 1;
  if (speedKmH < 90) return 2;
  if (speedKmH < 140) return 3;
  if (speedKmH < 195) return 4;
  if (speedKmH < 250) return 5;
  return 6;
}

/**
 * Calculates engine RPM (1000 - 8500) based on speed and gear.
 */
export function calculateRpm(speedKmH: number, gear: number): number {
  const gearMinSpeed = [0, 0, 45, 90, 140, 195, 250][gear] || 0;
  const gearMaxSpeed = [0, 45, 90, 140, 195, 250, 340][gear] || 340;
  const ratio = Math.max(0, Math.min(1, (speedKmH - gearMinSpeed) / (gearMaxSpeed - gearMinSpeed || 1)));
  const rpm = 2500 + ratio * 5500;
  return Math.round(rpm);
}

/**
 * Checks if a vehicle at a given track progress and lane collides with an obstacle.
 */
export function checkObstacleCollision(
  carProgress: number,
  carLane: number, // -1 to 1 continuous or discrete
  obstacle: TrackObstacle,
  toleranceProgress: number = 0.015
): boolean {
  const progressDiff = Math.abs(carProgress - obstacle.progress);
  if (progressDiff > toleranceProgress) return false;
  // Check lane proximity (within 0.5 lane width)
  const laneDiff = Math.abs(carLane - obstacle.lane);
  return laneDiff < 0.6;
}

/**
 * Default preset tracks ready to race or edit.
 */
export const DEFAULT_TRACKS: CustomTrack[] = [
  {
    id: 'track-neon-circuit',
    name: 'Neon Cyber Ring',
    theme: 'cyber_neon',
    lengthMeters: 1200,
    roadCurvePoints: [0, 0.2, 0.5, 0.2, -0.4, -0.6, -0.2, 0.3, 0.6, 0.1, -0.3, 0],
    laps: 2,
    description: 'Bioluminescent cityscape ring with wide chicanes and dual turbo pads.',
    obstacles: [
      { id: 'obs-1', type: 'boost_pad', progress: 0.15, lane: 0 },
      { id: 'obs-2', type: 'oil_slick', progress: 0.32, lane: -1 },
      { id: 'obs-3', type: 'neon_gate', progress: 0.50, lane: 0 },
      { id: 'obs-4', type: 'chicane', progress: 0.68, lane: 1 },
      { id: 'obs-5', type: 'boost_pad', progress: 0.85, lane: -1 },
    ],
  },
  {
    id: 'track-sunset-strip',
    name: 'Sunset Boulevard Sprint',
    theme: 'sunset_strip',
    lengthMeters: 1500,
    roadCurvePoints: [0, 0.1, -0.2, 0.4, 0.7, 0.3, -0.5, -0.8, -0.2, 0.2, 0],
    laps: 1,
    description: 'High-speed coastal sprint lined with synthwave palms and long straights.',
    obstacles: [
      { id: 'obs-s1', type: 'boost_pad', progress: 0.20, lane: 1 },
      { id: 'obs-s2', type: 'neon_gate', progress: 0.40, lane: 0 },
      { id: 'obs-s3', type: 'oil_slick', progress: 0.60, lane: 0 },
      { id: 'obs-s4', type: 'boost_pad', progress: 0.80, lane: -1 },
    ],
  },
  {
    id: 'track-tokyo-drift',
    name: 'Tokyo Midnight Expressway',
    theme: 'tokyo_midnight',
    lengthMeters: 1800,
    roadCurvePoints: [0, -0.5, -0.8, 0, 0.6, 0.9, 0.2, -0.4, -0.7, 0.5, 0],
    laps: 2,
    description: 'Technical highway curves with tight chicanes and heavy neon signage.',
    obstacles: [
      { id: 'obs-t1', type: 'chicane', progress: 0.18, lane: 0 },
      { id: 'obs-t2', type: 'boost_pad', progress: 0.35, lane: 1 },
      { id: 'obs-t3', type: 'oil_slick', progress: 0.55, lane: 1 },
      { id: 'obs-t4', type: 'neon_gate', progress: 0.72, lane: 0 },
      { id: 'obs-t5', type: 'boost_pad', progress: 0.90, lane: -1 },
    ],
  },
];

/**
 * Curated racing quotes, tech bursts, and speed text for the typing challenge.
 */
export const SAMPLE_RACE_TEXTS: string[] = [
  'Turbochargers spool as the tachometer swings past seven thousand revs. Shift at the apex and hold the clean line through the corner.',
  'Speed is an optical illusion until the tires grip the asphalt. Keep your eyes pinned on the horizon and let keystrokes dictate raw velocity.',
  'Precision is power. High octane fuel pulses through the injectors while twin exhaust pipes spit cyan fire across the straightaway.',
  'Accelerate into the night grid. Every correct letter unleashes horsepower, burning rubber and leaving rival drivers choked in digital smoke.',
  'The checkered flag awaits at the end of the circuit. Stay focused, maintain your rhythm, and activate maximum nitro when the gap opens.',
  'Adrenaline surges through the cockpit as the rev limiter screams. Feather the throttle, hit the boost pad, and claim the championship podium.',
];
