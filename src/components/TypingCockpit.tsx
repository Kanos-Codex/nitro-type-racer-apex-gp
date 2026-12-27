import React, { useRef, useEffect } from 'react';
import { Volume2, VolumeX, Pause, ArrowLeft, ArrowRight, Zap } from 'lucide-react';
import { soundManager } from '../game/soundEffects';

interface TypingCockpitProps {
  raceText: string;
  charIndex: number;
  inputError: boolean;
  speedKmH: number;
  rpm: number;
  gear: number;
  wpm: number;
  accuracy: number;
  nitroProgress: number; // 0 to 100
  nitroActive: boolean;
  playerLane: number;
  playerProgress: number;
  onLaneChange: (newLane: number) => void;
  onActivateNitro: () => void;
  onPause: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onCharacterInput: (char: string) => void;
  onBackspace: () => void;
  competitors: Array<{ id: string; name: string; color: string; progress: number }>;
}

export const TypingCockpit: React.FC<TypingCockpitProps> = ({
  raceText,
  charIndex,
  inputError,
  speedKmH,
  rpm,
  gear,
  wpm,
  accuracy,
  nitroProgress,
  nitroActive,
  playerLane,
  playerProgress,
  onLaneChange,
  onActivateNitro,
  onPause,
  isMuted,
  onToggleMute,
  onCharacterInput,
  onBackspace,
  competitors,
}) => {
  const hiddenInputRef = useRef<HTMLInputElement | null>(null);

  // Keep input auto-focused for typing
  useEffect(() => {
    const focusInput = () => {
      hiddenInputRef.current?.focus();
    };
    focusInput();
    window.addEventListener('click', focusInput);
    return () => window.removeEventListener('click', focusInput);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      onPause();
      return;
    }

    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      onLaneChange(Math.max(-1, playerLane - 1));
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      onLaneChange(Math.min(1, playerLane + 1));
      return;
    }

    if (e.key === ' ' && nitroProgress >= 100 && !nitroActive) {
      // Space can activate nitro if the target character is not space
      if (raceText[charIndex] !== ' ') {
        e.preventDefault();
        onActivateNitro();
        return;
      }
    }

    if (e.key === 'Backspace') {
      e.preventDefault();
      onBackspace();
      return;
    }

    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      onCharacterInput(e.key);
    }
  };

  // Render text segments
  const completedPart = raceText.slice(0, charIndex);
  const currentTargetChar = raceText[charIndex] || '';
  const upcomingPart = raceText.slice(charIndex + 1);

  // Tachometer percentage
  const rpmPercent = Math.min(100, Math.max(0, ((rpm - 1000) / 7500) * 100));

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 select-none">
      {/* Hidden input to capture physical & mobile keyboards */}
      <input
        ref={hiddenInputRef}
        type="text"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck="false"
        autoComplete="off"
        aria-label="Racing typing input"
        onKeyDown={handleKeyDown}
        className="pointer-events-auto absolute -top-96 left-0 opacity-0"
      />

      {/* TOP HUD CLUSTER */}
      <div className="flex items-start justify-between">
        {/* Left Telemetry Cluster: Speedometer & Tachometer */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-cyan-500/20 bg-black/60 p-3 shadow-2xl backdrop-blur-none">
          {/* Speed Digital Readout */}
          <div className="flex flex-col items-center justify-center">
            <span className="text-[10px] font-bold tracking-widest text-cyan-400">SPEED</span>
            <div className="flex items-baseline">
              <span className="text-3xl font-black tabular-nums tracking-tighter text-white drop-shadow-[0_0_10px_rgba(0,243,255,0.6)]">
                {speedKmH}
              </span>
              <span className="ml-1 text-[10px] font-semibold text-gray-400">KM/H</span>
            </div>
            <div className="mt-0.5 rounded bg-cyan-950/80 px-2 py-0.5 text-[10px] font-black tracking-wider text-cyan-300">
              GEAR {gear}
            </div>
          </div>

          {/* RPM Bar */}
          <div className="flex flex-col gap-1 w-24">
            <div className="flex justify-between text-[9px] font-bold text-gray-400">
              <span>RPM</span>
              <span className="tabular-nums text-cyan-300">{rpm}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-gray-900 border border-gray-700">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${rpmPercent}%`,
                  backgroundColor: rpmPercent > 80 ? '#ff0055' : rpmPercent > 50 ? '#facc15' : '#00f3ff',
                }}
              />
            </div>

            {/* Nitro Bar */}
            <div className="flex justify-between text-[9px] font-bold text-gray-400 mt-1">
              <span className="flex items-center gap-0.5 text-pink-400">
                <Zap className="h-2.5 w-2.5" /> NITRO
              </span>
              <span className="tabular-nums text-pink-300">{Math.round(nitroProgress)}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-gray-900 border border-gray-700">
              <div
                className={`h-full transition-all duration-100 ${
                  nitroProgress >= 100 ? 'bg-gradient-to-r from-pink-500 to-cyan-400 animate-pulse' : 'bg-pink-600'
                }`}
                style={{ width: `${nitroProgress}%` }}
              />
            </div>
          </div>
        </div>

        {/* Center Progress Minimap Bar */}
        <div className="pointer-events-auto hidden sm:flex flex-col items-center rounded-2xl border border-gray-800 bg-black/60 px-5 py-2.5 shadow-2xl">
          <div className="flex w-64 items-center justify-between text-[10px] font-bold text-gray-400 mb-1.5">
            <span>START</span>
            <span className="text-cyan-400 font-extrabold">FINISH 🏁</span>
          </div>

          <div className="relative h-3 w-64 rounded-full bg-gray-900/90 border border-gray-700">
            {/* Competitor Markers */}
            {competitors.map((c) => (
              <div
                key={c.id}
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full border border-black shadow"
                style={{
                  left: `${Math.min(100, Math.max(0, c.progress * 100))}%`,
                  backgroundColor: c.color,
                }}
                title={c.name}
              />
            ))}

            {/* Player Marker */}
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-4 w-4 rounded-full border-2 border-white bg-cyan-400 shadow-md shadow-cyan-400/80 animate-pulse"
              style={{ left: `${Math.min(100, Math.max(0, playerProgress * 100))}%` }}
            />
          </div>
        </div>

        {/* Right Stats & Utility Cluster */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-pink-500/20 bg-black/60 p-3 shadow-2xl">
          <div className="flex flex-col items-end pr-2 border-r border-gray-800">
            <span className="text-[10px] font-bold tracking-widest text-pink-400">PACE</span>
            <div className="flex items-baseline">
              <span className="text-2xl font-black tabular-nums text-white">{wpm}</span>
              <span className="ml-1 text-[10px] text-gray-400">WPM</span>
            </div>
            <span className="text-[10px] tabular-nums font-semibold text-gray-400">{accuracy}% ACC</span>
          </div>

          <div className="flex flex-col gap-1">
            <button
              onClick={onToggleMute}
              className="rounded-lg border border-gray-700 bg-gray-900/80 p-1.5 text-gray-300 hover:text-white transition"
              title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4 text-cyan-400" />}
            </button>
            <button
              onClick={onPause}
              className="rounded-lg border border-gray-700 bg-gray-900/80 p-1.5 text-gray-300 hover:text-white transition"
              title="Pause Race [Esc]"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* BOTTOM CLUSTER: TYPING DISPLAY & ON-SCREEN CONTROLS */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-3xl flex-col items-center gap-2">
        {/* Main Typing Passage Display Box */}
        <div
          onClick={() => hiddenInputRef.current?.focus()}
          className={`relative w-full cursor-text rounded-2xl border bg-black/80 p-4 shadow-2xl transition duration-150 ${
            inputError
              ? 'border-red-500 shadow-red-500/20 ring-2 ring-red-500/40 animate-shake'
              : 'border-cyan-500/30 shadow-cyan-500/10'
          }`}
        >
          <div className="font-mono text-base md:text-xl font-medium leading-relaxed tracking-wide">
            {/* Completed characters */}
            <span className="text-cyan-400 font-bold drop-shadow-[0_0_8px_rgba(0,243,255,0.7)]">
              {completedPart}
            </span>

            {/* Current Target character with active glowing caret */}
            {currentTargetChar && (
              <span
                className={`relative inline-block px-0.5 rounded ${
                  inputError
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'bg-cyan-500/30 text-white border-b-4 border-cyan-400'
                }`}
              >
                {currentTargetChar === ' ' ? '␣' : currentTargetChar}
              </span>
            )}

            {/* Upcoming characters */}
            <span className="text-gray-400">{upcomingPart}</span>
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-gray-400">
            <span>Type text to accelerate · Faster typing yields higher speed</span>
            <span className="hidden sm:inline">Use [A]/[D] or Arrow keys to steer lanes</span>
          </div>
        </div>

        {/* Mobile Steer & Nitro Touch Toolbar */}
        <div className="flex w-full items-center justify-between px-2 sm:hidden">
          <div className="flex gap-2">
            <button
              onClick={() => onLaneChange(Math.max(-1, playerLane - 1))}
              className="flex h-11 w-14 items-center justify-center rounded-xl border border-gray-700 bg-gray-900/90 text-white active:scale-95 shadow-lg"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              onClick={() => onLaneChange(Math.min(1, playerLane + 1))}
              className="flex h-11 w-14 items-center justify-center rounded-xl border border-gray-700 bg-gray-900/90 text-white active:scale-95 shadow-lg"
            >
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>

          <button
            onClick={() => hiddenInputRef.current?.focus()}
            className="rounded-xl border border-cyan-500/40 bg-cyan-950/70 px-3 py-2 text-xs font-bold text-cyan-300"
          >
            Open Keyboard
          </button>

          <button
            onClick={onActivateNitro}
            disabled={nitroProgress < 100 || nitroActive}
            className={`flex h-11 items-center gap-1.5 rounded-xl px-4 text-xs font-black transition shadow-lg ${
              nitroProgress >= 100
                ? 'bg-gradient-to-r from-pink-500 to-cyan-400 text-black active:scale-95 animate-bounce'
                : 'bg-gray-800 text-gray-500 opacity-50'
            }`}
          >
            <Zap className="h-4 w-4 fill-current" />
            NITRO
          </button>
        </div>
      </div>
    </div>
  );
};
