import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateWpm,
  calculateAccuracy,
  calculateSpeedKmH,
  calculateGear,
  calculateRpm,
  checkObstacleCollision,
  TrackObstacle,
} from './racingLogic.ts';

test('WPM calculation computes correct words per minute', () => {
  // 50 characters in 30 seconds = 10 words in 0.5 minutes = 20 WPM
  assert.equal(calculateWpm(50, 30), 20);

  // 150 characters in 30 seconds = 30 words in 0.5 min = 60 WPM
  assert.equal(calculateWpm(150, 30), 60);

  // 0 characters or 0 seconds
  assert.equal(calculateWpm(0, 30), 0);
  assert.equal(calculateWpm(50, 0), 0);
});

test('Accuracy calculation handles 0 keystrokes and ratios', () => {
  assert.equal(calculateAccuracy(0, 0), 100);
  assert.equal(calculateAccuracy(50, 50), 100);
  assert.equal(calculateAccuracy(45, 50), 90);
  assert.equal(calculateAccuracy(0, 10), 0);
});

test('Car speed calculation accelerates with higher typing WPM and nitro', () => {
  const idleSpeed = calculateSpeedKmH(0, false, false, true);
  assert.equal(idleSpeed, 25);

  const speed60Wpm = calculateSpeedKmH(60, false, false, true);
  // 25 + 60 * 1.8 = 133
  assert.equal(speed60Wpm, 133);

  const nitroSpeed = calculateSpeedKmH(60, true, false, true);
  // 133 + 65 = 198
  assert.equal(nitroSpeed, 198);

  const penaltySpeed = calculateSpeedKmH(60, false, true, true);
  // 133 * 0.6 = ~80
  assert.equal(penaltySpeed, 80);

  // When not rolling (e.g. countdown or paused)
  assert.equal(calculateSpeedKmH(80, false, false, false), 0);
});

test('Gear shifts appropriately across velocity thresholds', () => {
  assert.equal(calculateGear(30), 1);
  assert.equal(calculateGear(70), 2);
  assert.equal(calculateGear(120), 3);
  assert.equal(calculateGear(160), 4);
  assert.equal(calculateGear(210), 5);
  assert.equal(calculateGear(280), 6);
});

test('Engine RPM increases with velocity within gear band', () => {
  const lowRpm = calculateRpm(45, 2);
  const highRpm = calculateRpm(85, 2);
  assert.ok(highRpm > lowRpm, `Expected ${highRpm} > ${lowRpm}`);
  assert.ok(lowRpm >= 2500, `Low RPM should be >= 2500, got ${lowRpm}`);
  assert.ok(highRpm <= 8500, `High RPM should be <= 8500, got ${highRpm}`);
});

test('Obstacle collision detection detects hits within tolerance', () => {
  const obstacle: TrackObstacle = {
    id: 'test-obs',
    type: 'boost_pad',
    progress: 0.50,
    lane: 0,
  };

  // Direct hit at lane 0 and progress 0.505
  assert.equal(checkObstacleCollision(0.505, 0, obstacle), true);

  // Far away progress
  assert.equal(checkObstacleCollision(0.55, 0, obstacle), false);

  // Different lane (car at lane 1 vs obstacle at lane 0)
  assert.equal(checkObstacleCollision(0.505, 1, obstacle), false);
});
