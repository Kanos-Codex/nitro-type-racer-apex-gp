/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  CustomTrack,
  DEFAULT_TRACKS,
  SAMPLE_RACE_TEXTS,
  calculateWpm,
  calculateAccuracy,
  calculateSpeedKmH,
  calculateGear,
  calculateRpm,
  checkObstacleCollision,
} from './game/racingLogic';
import { soundManager } from './game/soundEffects';
import { RaceCanvas, CompetitorCar } from './components/RaceCanvas';
import { TypingCockpit } from './components/TypingCockpit';
import { TrackEditor } from './components/TrackEditor';
import { MultiplayerLobby, MultiplayerRoomState } from './components/MultiplayerLobby';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Play, PenTool, Users, Trophy, RotateCcw, Volume2, VolumeX, Flame } from 'lucide-react';

type GameScreen = 'title' | 'playing' | 'paused' | 'victory' | 'editor' | 'multiplayer';

export default function App() {
  const [screen, setScreen] = useState<GameScreen>('title');
  const [currentTrack, setCurrentTrack] = useState<CustomTrack>(DEFAULT_TRACKS[0]);
  const [raceText, setRaceText] = useState<string>(SAMPLE_RACE_TEXTS[0]);
  const [charIndex, setCharIndex] = useState(0);
  const [inputError, setInputError] = useState(false);

  // Real-time race metrics
  const [playerProgress, setPlayerProgress] = useState(0);
  const [playerLane, setPlayerLane] = useState(0); // -1 Left, 0 Center, 1 Right
  const [playerSpeedKmH, setPlayerSpeedKmH] = useState(0);
  const [liveWpm, setLiveWpm] = useState(0);
  const [accuracy, setAccuracy] = useState(100);
  const [gear, setGear] = useState(1);
  const [rpm, setRpm] = useState(1000);
  const [nitroProgress, setNitroProgress] = useState(0);
  const [nitroActive, setNitroActive] = useState(false);
  const [penaltyActive, setPenaltyActive] = useState(false);
  const [isMuted, setIsMuted] = useState(soundManager.getMuted());

  // Countdown state: 3, 2, 1, 0 (0 = racing)
  const [countdown, setCountdown] = useState<number | null>(null);

  // Statistics snapshots
  const startTimeRef = useRef<number>(0);
  const totalKeystrokesRef = useRef<number>(0);
  const correctKeystrokesRef = useRef<number>(0);
  const finishTimeRef = useRef<number>(0);
  const [finalStats, setFinalStats] = useState({
    wpm: 0,
    accuracy: 100,
    timeSeconds: 0,
    topSpeed: 0,
    rank: 1,
  });

  // Competitor Cars
  const [competitors, setCompetitors] = useState<CompetitorCar[]>([]);

  // Multiplayer session references
  const multiplayerSocketRef = useRef<WebSocket | null>(null);
  const multiplayerRoomRef = useRef<MultiplayerRoomState | null>(null);
  const localPlayerIdRef = useRef<string | null>(null);
  const [isMultiplayer, setIsMultiplayer] = useState(false);

  // Sync state with body attribute for ultra-mode & styling
  useEffect(() => {
    const bodyState = screen === 'playing' ? 'playing' : screen === 'paused' ? 'paused' : screen === 'victory' ? 'gameover' : 'title';
    document.body.dataset.state = bodyState;
  }, [screen]);

  // Check URL parameters (e.g. ?autostart=1)
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('autostart') === '1') {
      startRace(DEFAULT_TRACKS[0]);
    }
  }, []);

  // Initialize competitors for single player
  const setupAiCompetitors = () => {
    return [
      {
        id: 'ai-1',
        name: 'Apex Phantom',
        color: '#ff007f',
        progress: 0,
        lane: -1,
        speedKmH: 70,
        nitroActive: false,
      },
      {
        id: 'ai-2',
        name: 'Turbo Byte',
        color: '#ffe600',
        progress: 0,
        lane: 1,
        speedKmH: 60,
        nitroActive: false,
      },
      {
        id: 'ai-3',
        name: 'Viper Drift',
        color: '#9d4edd',
        progress: 0,
        lane: 0,
        speedKmH: 55,
        nitroActive: false,
      },
    ];
  };

  // Start race handler
  const startRace = (trackToRace: CustomTrack = DEFAULT_TRACKS[0], customPassage?: string) => {
    setCurrentTrack(trackToRace);
    const chosenText = customPassage || SAMPLE_RACE_TEXTS[Math.floor(Math.random() * SAMPLE_RACE_TEXTS.length)];
    setRaceText(chosenText);
    setCharIndex(0);
    setInputError(false);
    setPlayerProgress(0);
    setPlayerLane(0);
    setPlayerSpeedKmH(0);
    setLiveWpm(0);
    setAccuracy(100);
    setGear(1);
    setRpm(1000);
    setNitroProgress(0);
    setNitroActive(false);
    setPenaltyActive(false);

    totalKeystrokesRef.current = 0;
    correctKeystrokesRef.current = 0;
    setIsMultiplayer(false);

    setCompetitors(setupAiCompetitors());
    setScreen('playing');

    // Run 3-second countdown
    setCountdown(3);
    soundManager.playCountdown(false);

    const countInterval = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(countInterval);
          soundManager.playCountdown(true);
          startTimeRef.current = performance.now();
          return null;
        }
        soundManager.playCountdown(false);
        return prev - 1;
      });
    }, 1000);
  };

  // Start Multiplayer race
  const startMultiplayerRace = (
    socket: WebSocket,
    room: MultiplayerRoomState,
    localId: string,
    initialRoomState: MultiplayerRoomState
  ) => {
    multiplayerSocketRef.current = socket;
    multiplayerRoomRef.current = room;
    localPlayerIdRef.current = localId;
    setIsMultiplayer(true);

    setCurrentTrack(room.track);
    setRaceText(room.raceText);
    setCharIndex(0);
    setInputError(false);
    setPlayerProgress(0);
    setPlayerLane(0);
    setPlayerSpeedKmH(0);
    setLiveWpm(0);
    setAccuracy(100);
    setNitroProgress(0);
    setNitroActive(false);
    setPenaltyActive(false);

    totalKeystrokesRef.current = 0;
    correctKeystrokesRef.current = 0;

    // Convert room opponents to competitor cars
    const otherPlayers = room.players
      .filter((p) => p.id !== localId)
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        progress: p.progress,
        lane: p.lane,
        speedKmH: p.speedKmH,
        nitroActive: p.nitroActive,
      }));
    setCompetitors(otherPlayers);

    setScreen('playing');

    if (initialRoomState.status === 'countdown') {
      setCountdown(initialRoomState.countdown || 3);
      soundManager.playCountdown(false);
    } else {
      setCountdown(null);
      startTimeRef.current = performance.now();
    }

    // Attach in-race socket handler
    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'race:countdown') {
          setCountdown(msg.countdown);
          soundManager.playCountdown(false);
        } else if (msg.type === 'race:start') {
          setCountdown(null);
          soundManager.playCountdown(true);
          startTimeRef.current = performance.now();
        } else if (msg.type === 'telemetry:update') {
          if (msg.playerId !== localPlayerIdRef.current) {
            setCompetitors((prev) =>
              prev.map((c) =>
                c.id === msg.playerId
                  ? {
                      ...c,
                      progress: msg.progress,
                      lane: msg.lane,
                      speedKmH: msg.speedKmH,
                      nitroActive: msg.nitroActive,
                    }
                  : c
              )
            );
          }
        } else if (msg.type === 'race:complete') {
          // If race completes for all
        }
      } catch {
        // ignore
      }
    };
  };

  // Nitro activation
  const activateNitro = () => {
    if (nitroProgress >= 100 && !nitroActive) {
      setNitroActive(true);
      soundManager.playNitroBoost();
      setTimeout(() => {
        setNitroActive(false);
        setNitroProgress(0);
      }, 3500);
    }
  };

  // Keyboard input handler
  const handleCharacterInput = (typedChar: string) => {
    if (countdown !== null || screen !== 'playing') return;

    totalKeystrokesRef.current += 1;
    const targetChar = raceText[charIndex];

    if (typedChar === targetChar) {
      // Correct keystroke
      correctKeystrokesRef.current += 1;
      const nextIndex = charIndex + 1;
      setCharIndex(nextIndex);
      setInputError(false);
      soundManager.playKeyClick();

      // Nitro charge builds with correct keystrokes
      setNitroProgress((prev) => Math.min(100, prev + 2.5));

      // Calculate progress along track length
      const textProgress = nextIndex / raceText.length;
      setPlayerProgress(textProgress);

      // Check race finish
      if (nextIndex >= raceText.length) {
        handleFinishRace();
      }
    } else {
      // Typing mistake
      setInputError(true);
      soundManager.playError();
      // Drop nitro streak slightly
      setNitroProgress((prev) => Math.max(0, prev - 5));
    }
  };

  const handleBackspace = () => {
    if (inputError) {
      setInputError(false);
    }
  };

  // Check race finish
  const handleFinishRace = () => {
    const elapsedSeconds = Math.max(1, (performance.now() - startTimeRef.current) / 1000);
    finishTimeRef.current = elapsedSeconds;
    const finalWpm = calculateWpm(correctKeystrokesRef.current, elapsedSeconds);
    const finalAcc = calculateAccuracy(correctKeystrokesRef.current, totalKeystrokesRef.current);

    // Calculate rank against competitors
    const opponentsAhead = competitors.filter((c) => c.progress >= 1).length;
    const rank = opponentsAhead + 1;

    setFinalStats({
      wpm: finalWpm,
      accuracy: finalAcc,
      timeSeconds: Number(elapsedSeconds.toFixed(1)),
      topSpeed: calculateSpeedKmH(finalWpm, true, false, true),
      rank,
    });

    soundManager.stopEngine();
    soundManager.playVictory();
    setScreen('victory');

    // If multiplayer, notify server
    if (isMultiplayer && multiplayerSocketRef.current) {
      multiplayerSocketRef.current.send(
        JSON.stringify({
          type: 'player:typing',
          progress: 1.0,
          wpm: finalWpm,
          accuracy: finalAcc,
          speedKmH: 0,
        })
      );
    }
  };

  // Main 60Hz Telemetry & Simulation Tick
  useEffect(() => {
    if (screen !== 'playing') {
      soundManager.stopEngine();
      return;
    }

    let timer: number;
    const tick = () => {
      const now = performance.now();
      const elapsed = Math.max(0.2, (now - startTimeRef.current) / 1000);

      // Compute Live WPM & Accuracy
      const currentWpm = calculateWpm(correctKeystrokesRef.current, elapsed);
      const currentAcc = calculateAccuracy(correctKeystrokesRef.current, totalKeystrokesRef.current);
      setLiveWpm(currentWpm);
      setAccuracy(currentAcc);

      // Compute Speed, Gear, and Engine RPM
      const isRolling = countdown === null;
      const speed = calculateSpeedKmH(currentWpm, nitroActive, penaltyActive, isRolling);
      const currentGear = calculateGear(speed);
      const currentRpm = calculateRpm(speed, currentGear);

      setPlayerSpeedKmH(speed);
      setGear(currentGear);
      setRpm(currentRpm);

      // Update engine audio
      if (isRolling) {
        soundManager.updateEngine(currentRpm, speed);
      } else {
        soundManager.stopEngine();
      }

      // Check Obstacle collisions
      if (isRolling) {
        currentTrack.obstacles.forEach((obs) => {
          if (checkObstacleCollision(playerProgress, playerLane, obs)) {
            if (obs.type === 'boost_pad') {
              soundManager.playBoostPad();
              setNitroProgress(100);
            } else if (obs.type === 'oil_slick' || obs.type === 'chicane') {
              if (!penaltyActive) {
                soundManager.playSkid();
                setPenaltyActive(true);
                setTimeout(() => setPenaltyActive(false), 1200);
              }
            }
          }
        });
      }

      // Single Player AI Competitors Simulation
      if (!isMultiplayer && isRolling) {
        setCompetitors((prev) =>
          prev.map((c, i) => {
            // AI typing speed simulation based on archetype
            const baseWpm = i === 0 ? 68 : i === 1 ? 58 : 48;
            const variance = Math.sin(now * 0.001 + i) * 8;
            const aiWpm = baseWpm + variance;
            const aiSpeed = calculateSpeedKmH(aiWpm, c.nitroActive, false, true);
            const deltaProgress = (aiSpeed / 3600 / (currentTrack.lengthMeters / 1000)) * 0.05;
            const newProg = Math.min(1.0, c.progress + deltaProgress);

            return {
              ...c,
              speedKmH: aiSpeed,
              progress: newProg,
              nitroActive: Math.random() < 0.02,
            };
          })
        );
      }

      // Broadcast Multiplayer Telemetry throttled
      if (isMultiplayer && multiplayerSocketRef.current && isRolling) {
        if (multiplayerSocketRef.current.readyState === WebSocket.OPEN) {
          multiplayerSocketRef.current.send(
            JSON.stringify({
              type: 'player:typing',
              progress: playerProgress,
              wpm: currentWpm,
              accuracy: currentAcc,
              speedKmH: speed,
              lane: playerLane,
              nitroActive,
            })
          );
        }
      }

      timer = requestAnimationFrame(tick);
    };

    timer = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(timer);
  }, [screen, countdown, nitroActive, penaltyActive, playerProgress, playerLane, isMultiplayer, currentTrack]);

  // Handle title screen Enter or Space to start
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (screen === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startRace(DEFAULT_TRACKS[0]);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [screen]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0a0a14] font-sans text-white select-none">
      {/* 1. 3D Pseudo-Outrun Race Canvas (Always mounted in background) */}
      <RaceCanvas
        track={currentTrack}
        playerProgress={playerProgress}
        playerLane={playerLane}
        playerSpeedKmH={playerSpeedKmH}
        nitroActive={nitroActive}
        penaltyActive={penaltyActive}
        competitors={competitors}
      />

      {/* 2. TITLE SCREEN VIEW */}
      {screen === 'title' && (
        <div className="absolute inset-0 flex flex-col justify-between p-6 z-20 bg-gradient-to-t from-black/80 via-black/40 to-black/70">
          {/* Top Bar with PWA Install Button and Audio Toggle */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-3 w-3 rounded-full bg-cyan-400 animate-pulse" />
              <span className="text-xs font-bold tracking-widest text-cyan-300 uppercase">
                Apex Grand Prix Simulation
              </span>
            </div>

            <div className="flex items-center gap-3">
              <PWAInstallButton />
              <button
                onClick={() => setIsMuted(soundManager.toggleMute())}
                className="rounded-lg border border-gray-700 bg-gray-900/80 p-2 text-gray-300 hover:text-white transition"
                title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
              >
                {isMuted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4 text-cyan-400" />}
              </button>
            </div>
          </div>

          {/* Center Stage: Title Lockup & Primary Start Handshake */}
          <div className="mx-auto flex w-full max-w-xl flex-col items-center text-center">
            {/* Bespoke Inline SVG Title Emblem Lockup */}
            <svg viewBox="0 0 460 110" className="w-full max-w-md drop-shadow-[0_0_25px_rgba(0,243,255,0.4)]">
              <defs>
                <linearGradient id="titleCyan" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#00f3ff" />
                  <stop offset="100%" stopColor="#0088ff" />
                </linearGradient>
                <linearGradient id="titlePink" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#ff007f" />
                  <stop offset="100%" stopColor="#ff5500" />
                </linearGradient>
              </defs>
              <text
                x="230"
                y="52"
                textAnchor="middle"
                fontSize="48"
                fontWeight="900"
                letterSpacing="4"
                fill="url(#titleCyan)"
                fontFamily="system-ui, sans-serif"
                style={{ fontStyle: 'italic' }}
              >
                NITRO TYPE
              </text>
              <text
                x="230"
                y="94"
                textAnchor="middle"
                fontSize="36"
                fontWeight="900"
                letterSpacing="8"
                fill="url(#titlePink)"
                fontFamily="system-ui, sans-serif"
                style={{ fontStyle: 'italic' }}
              >
                RACER
              </text>
            </svg>

            <p className="mt-1 text-xs font-semibold tracking-wider text-cyan-300/80 uppercase">
              Faster Typing Accelerates The Vehicle · Precision Unlocks Nitro
            </p>

            {/* Primary Action Buttons */}
            <div className="mt-8 flex flex-col sm:flex-row gap-3 w-full max-w-md">
              <button
                onClick={() => startRace(DEFAULT_TRACKS[0])}
                data-start="true"
                data-testid="start-solo-btn"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 py-3.5 px-6 text-sm font-black tracking-wide text-black shadow-lg shadow-cyan-500/30 hover:scale-105 active:scale-95 transition"
              >
                <Play className="h-4 w-4 fill-black" />
                START SOLO SPRINT
              </button>

              <button
                onClick={() => setScreen('multiplayer')}
                data-testid="multiplayer-btn"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-pink-500/50 bg-pink-950/60 py-3.5 px-6 text-sm font-black tracking-wide text-pink-300 shadow-lg shadow-pink-500/20 hover:bg-pink-900/60 active:scale-95 transition"
              >
                <Users className="h-4 w-4" />
                MULTIPLAYER GP
              </button>
            </div>

            <div className="mt-3 w-full max-w-md">
              <button
                onClick={() => setScreen('editor')}
                data-testid="track-editor-btn"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-700 bg-gray-900/80 py-2.5 px-4 text-xs font-bold text-gray-200 hover:border-cyan-400 hover:text-white transition"
              >
                <PenTool className="h-3.5 w-3.5 text-cyan-400" />
                CUSTOM TRACK ARCHITECT
              </button>
            </div>
          </div>

          {/* Bottom Control Hint */}
          <div className="text-center text-[11px] font-medium text-gray-500">
            Type Text Speed · A / D Steer Lanes · Space Nitro · Esc Pause
          </div>
        </div>
      )}

      {/* 3. PLAYING HUD & COCKPIT */}
      {screen === 'playing' && (
        <>
          <TypingCockpit
            raceText={raceText}
            charIndex={charIndex}
            inputError={inputError}
            speedKmH={playerSpeedKmH}
            rpm={rpm}
            gear={gear}
            wpm={liveWpm}
            accuracy={accuracy}
            nitroProgress={nitroProgress}
            nitroActive={nitroActive}
            playerLane={playerLane}
            playerProgress={playerProgress}
            onLaneChange={(lane) => setPlayerLane(lane)}
            onActivateNitro={activateNitro}
            onPause={() => setScreen('paused')}
            isMuted={isMuted}
            onToggleMute={() => setIsMuted(soundManager.toggleMute())}
            onCharacterInput={handleCharacterInput}
            onBackspace={handleBackspace}
            competitors={competitors}
          />

          {/* Countdown Overlay (3, 2, 1, GO!) */}
          {countdown !== null && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-30 pointer-events-none">
              <span className="text-8xl md:text-9xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-yellow-300 via-pink-500 to-cyan-400 drop-shadow-[0_0_40px_rgba(255,0,128,0.8)] animate-bounce">
                {countdown}
              </span>
            </div>
          )}
        </>
      )}

      {/* 4. PAUSE MODAL */}
      {screen === 'paused' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-cyan-500/40 bg-[#121424] p-6 shadow-2xl text-center">
            <h2 className="text-2xl font-black italic tracking-wider text-cyan-400 mb-2">
              RACE PAUSED
            </h2>
            <p className="text-xs text-gray-400 mb-6">
              Track: {currentTrack.name} · {Math.round(playerProgress * 100)}% Complete
            </p>

            <div className="space-y-3">
              <button
                onClick={() => setScreen('playing')}
                className="w-full rounded-xl bg-cyan-500 py-3 text-sm font-black text-black hover:bg-cyan-400 transition"
              >
                RESUME RACE [ESC]
              </button>
              <button
                onClick={() => startRace(currentTrack)}
                className="w-full rounded-xl border border-gray-700 bg-gray-800 py-2.5 text-xs font-bold hover:bg-gray-700 transition"
              >
                RESTART TRACK
              </button>
              <button
                onClick={() => setScreen('title')}
                className="w-full rounded-xl border border-gray-700 bg-gray-800 py-2.5 text-xs font-bold hover:bg-gray-700 transition"
              >
                MAIN TITLE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. VICTORY / STAGE CLEAR MODAL */}
      {screen === 'victory' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-pink-500/50 bg-[#121424] p-6 shadow-2xl text-center">
            {/* Header Lockup */}
            <div className="flex justify-center mb-3">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-yellow-500 to-amber-300 text-black shadow-lg shadow-yellow-500/30">
                <Trophy className="h-8 w-8" />
              </div>
            </div>

            <h2 className="text-2xl font-black italic tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-pink-400 to-cyan-400">
              {finalStats.rank === 1 ? '1ST PLACE PODIUM!' : `RACE FINISHED · ${finalStats.rank}TH PLACE`}
            </h2>
            <p className="text-xs text-gray-400 mt-1 mb-5">
              {currentTrack.name} · {currentTrack.lengthMeters} Meters
            </p>

            {/* Performance Stat Tiles */}
            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="rounded-xl border border-gray-800 bg-[#181a30] p-3 text-center">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Speed Rating</span>
                <div className="text-2xl font-black text-cyan-400 tabular-nums">
                  {finalStats.wpm} <span className="text-xs font-normal text-gray-400">WPM</span>
                </div>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#181a30] p-3 text-center">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Accuracy</span>
                <div className="text-2xl font-black text-pink-400 tabular-nums">
                  {finalStats.accuracy}%
                </div>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#181a30] p-3 text-center">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Course Time</span>
                <div className="text-2xl font-black text-white tabular-nums">
                  {finalStats.timeSeconds}s
                </div>
              </div>

              <div className="rounded-xl border border-gray-800 bg-[#181a30] p-3 text-center">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Peak Velocity</span>
                <div className="text-2xl font-black text-yellow-400 tabular-nums">
                  {finalStats.topSpeed} <span className="text-xs font-normal text-gray-400">KM/H</span>
                </div>
              </div>
            </div>

            {/* Action CTAs */}
            <div className="flex gap-3">
              <button
                onClick={() => startRace(currentTrack)}
                data-start="true"
                data-testid="play-again-btn"
                className="flex-1 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 py-3 text-xs font-black text-black hover:scale-105 active:scale-95 transition"
              >
                RACE AGAIN
              </button>
              <button
                onClick={() => setScreen('title')}
                className="flex-1 rounded-xl border border-gray-700 bg-gray-800 py-3 text-xs font-bold text-white hover:bg-gray-700 transition"
              >
                BACK TO TITLE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. TRACK ARCHITECT EDITOR */}
      {screen === 'editor' && (
        <div className="absolute inset-0 z-30">
          <TrackEditor
            onBack={() => setScreen('title')}
            onTestDrive={(customTrack) => startRace(customTrack)}
          />
        </div>
      )}

      {/* 7. MULTIPLAYER LOBBY */}
      {screen === 'multiplayer' && (
        <div className="absolute inset-0 z-30">
          <MultiplayerLobby
            onBack={() => setScreen('title')}
            onStartMultiplayerRace={startMultiplayerRace}
          />
        </div>
      )}
    </div>
  );
}
