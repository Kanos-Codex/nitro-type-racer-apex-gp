import React, { useState, useEffect, useRef } from 'react';
import { CustomTrack, DEFAULT_TRACKS } from '../game/racingLogic';
import { Users, Plus, Key, Trophy, ArrowLeft, RefreshCw, Send, CheckCircle2 } from 'lucide-react';

export interface MultiplayerPlayer {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
  isReady: boolean;
  progress: number;
  wpm: number;
  accuracy: number;
  speedKmH: number;
  lane: number;
  nitroActive: boolean;
  finishTime: number | null;
  finishRank: number | null;
}

export interface MultiplayerRoomState {
  id: string;
  name: string;
  hostId: string;
  track: CustomTrack;
  raceText: string;
  status: 'lobby' | 'countdown' | 'racing' | 'finished';
  countdown: number;
  players: MultiplayerPlayer[];
}

interface MultiplayerLobbyProps {
  onBack: () => void;
  onStartMultiplayerRace: (
    socket: WebSocket,
    room: MultiplayerRoomState,
    localPlayerId: string,
    initialRoomState: MultiplayerRoomState
  ) => void;
}

const CAR_COLORS = [
  { name: 'Neon Cyan', hex: '#00f3ff' },
  { name: 'Cyber Pink', hex: '#ff007f' },
  { name: 'Electric Gold', hex: '#ffe600' },
  { name: 'Acid Green', hex: '#39ff14' },
  { name: 'Hyper Violet', hex: '#9d4edd' },
  { name: 'Solar Flare', hex: '#ff5500' },
];

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({ onBack, onStartMultiplayerRace }) => {
  const [playerName, setPlayerName] = useState(() => {
    return (typeof window !== 'undefined' && localStorage.getItem('apex_racer_name')) || 'GhostRider';
  });
  const [playerColor, setPlayerColor] = useState('#00f3ff');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [selectedTrack, setSelectedTrack] = useState<CustomTrack>(DEFAULT_TRACKS[0]);
  const [publicRooms, setPublicRooms] = useState<Array<{ id: string; name: string; trackName: string; playerCount: number; status: string }>>([]);
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Active connected room state
  const [currentRoom, setCurrentRoom] = useState<MultiplayerRoomState | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);

  const socketRef = useRef<WebSocket | null>(null);

  // Fetch available rooms
  const refreshRooms = async () => {
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = await res.json();
        setPublicRooms(data.rooms || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshRooms();
    const interval = setInterval(refreshRooms, 4000);
    return () => clearInterval(interval);
  }, []);

  const currentRoomRef = useRef<MultiplayerRoomState | null>(null);
  const localPlayerIdRef = useRef<string | null>(null);

  useEffect(() => {
    currentRoomRef.current = currentRoom;
  }, [currentRoom]);

  useEffect(() => {
    localPlayerIdRef.current = localPlayerId;
  }, [localPlayerId]);

  const handleSocketMessage = (event: MessageEvent) => {
    try {
      const msg = JSON.parse(event.data);
      if (msg.type === 'room:joined') {
        setCurrentRoom(msg.room);
        currentRoomRef.current = msg.room;
        setLocalPlayerId(msg.playerId);
        localPlayerIdRef.current = msg.playerId;
        setErrorMessage(null);
        setIsConnecting(false);
      } else if (msg.type === 'room:update') {
        setCurrentRoom(msg.room);
        currentRoomRef.current = msg.room;
      } else if (msg.type === 'race:countdown' || msg.type === 'race:start') {
        const room = currentRoomRef.current;
        const pId = localPlayerIdRef.current;
        const ws = socketRef.current;
        if (room && pId && ws) {
          onStartMultiplayerRace(ws, room, pId, {
            ...room,
            status: msg.type === 'race:start' ? 'racing' : 'countdown',
            countdown: msg.countdown ?? room.countdown,
          });
        }
      } else if (msg.type === 'error') {
        setErrorMessage(msg.message);
        setIsConnecting(false);
      }
    } catch {
      // ignore
    }
  };

  const connectWebSocket = (): Promise<WebSocket> => {
    return new Promise((resolve, reject) => {
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        resolve(socketRef.current);
        return;
      }
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);

      ws.onmessage = handleSocketMessage;

      ws.onopen = () => {
        socketRef.current = ws;
        resolve(ws);
      };

      ws.onerror = (err) => {
        reject(err);
      };
    });
  };

  const handleCreateRoom = async () => {
    if (!playerName.trim()) return;
    setIsConnecting(true);
    setErrorMessage(null);
    localStorage.setItem('apex_racer_name', playerName);

    try {
      const ws = await connectWebSocket();
      ws.send(
        JSON.stringify({
          type: 'create:room',
          playerName: playerName.trim(),
          playerColor,
          track: selectedTrack,
          roomName: `${playerName}'s GP`,
        })
      );
    } catch {
      setErrorMessage('Failed to connect to multiplayer server.');
      setIsConnecting(false);
    }
  };

  const handleJoinRoom = async (code: string) => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed || !playerName.trim()) return;
    setIsConnecting(true);
    setErrorMessage(null);
    localStorage.setItem('apex_racer_name', playerName);

    try {
      const ws = await connectWebSocket();
      ws.send(
        JSON.stringify({
          type: 'join:room',
          roomId: trimmed,
          playerName: playerName.trim(),
          playerColor,
        })
      );
    } catch {
      setErrorMessage('Failed to join race room.');
      setIsConnecting(false);
    }
  };

  const handleToggleReady = () => {
    if (!socketRef.current || !currentRoom || !localPlayerId) return;
    const localPlayer = currentRoom.players.find((p) => p.id === localPlayerId);
    socketRef.current.send(
      JSON.stringify({
        type: 'player:ready',
        ready: !localPlayer?.isReady,
      })
    );
  };

  const handleHostStart = () => {
    if (!socketRef.current || !currentRoom) return;
    socketRef.current.send(
      JSON.stringify({
        type: 'host:start',
      })
    );
  };

  const isLocalHost = currentRoom?.hostId === localPlayerId;
  const localPlayer = currentRoom?.players.find((p) => p.id === localPlayerId);

  // If already inside a room lobby
  if (currentRoom) {
    return (
      <div className="flex h-screen w-screen flex-col bg-[#0b0c16] text-white">
        {/* Lobby Top Bar */}
        <div className="flex items-center justify-between border-b border-gray-800 bg-[#121424] px-6 py-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => {
                socketRef.current?.close();
                setCurrentRoom(null);
              }}
              className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1.5 text-xs font-semibold hover:bg-gray-700 transition"
            >
              <ArrowLeft className="h-4 w-4" />
              Leave Room
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black text-cyan-400">{currentRoom.name}</h1>
                <span className="rounded-md bg-cyan-950 px-2 py-0.5 text-xs font-mono font-bold text-cyan-300">
                  CODE: {currentRoom.id}
                </span>
              </div>
              <p className="text-xs text-gray-400">
                Track: {currentRoom.track.name} ({currentRoom.track.lengthMeters}m)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isLocalHost ? (
              <button
                onClick={handleHostStart}
                data-testid="host-start-btn"
                className="rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 px-6 py-2.5 text-sm font-black text-black shadow-lg shadow-green-500/30 hover:scale-105 active:scale-95 transition"
              >
                LAUNCH GRAND PRIX
              </button>
            ) : (
              <button
                onClick={handleToggleReady}
                className={`rounded-xl px-6 py-2.5 text-sm font-bold transition ${
                  localPlayer?.isReady
                    ? 'bg-green-500 text-black'
                    : 'bg-yellow-500 text-black hover:bg-yellow-400'
                }`}
              >
                {localPlayer?.isReady ? 'READY TO RACE!' : 'CLICK TO READY'}
              </button>
            )}
          </div>
        </div>

        {/* Racers Grid */}
        <div className="flex flex-1 flex-col p-6 max-w-5xl mx-auto w-full">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400">
              Connected Racers ({currentRoom.players.length}/8)
            </h2>
            <span className="text-xs text-gray-500">
              Typing speed determines acceleration once race launches
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {currentRoom.players.map((p) => (
              <div
                key={p.id}
                className="relative flex flex-col justify-between rounded-xl border border-gray-800 bg-[#141628] p-4 shadow-xl"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="h-10 w-10 rounded-full border-2 border-white/40 flex items-center justify-center font-black shadow-md"
                    style={{ backgroundColor: p.color }}
                  >
                    🏎️
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm text-white">{p.name}</span>
                      {p.isHost && (
                        <span className="rounded bg-yellow-950 px-1.5 py-0.2 text-[9px] font-bold text-yellow-400">
                          HOST
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-gray-400">
                      {p.id === localPlayerId ? '(You)' : 'Opponent'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-gray-800/80 pt-3">
                  <span className="text-xs text-gray-400">Status</span>
                  <span
                    className={`flex items-center gap-1 text-xs font-bold ${
                      p.isReady || p.isHost ? 'text-green-400' : 'text-yellow-400'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {p.isHost ? 'Host' : p.isReady ? 'Ready' : 'Waiting...'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-auto rounded-xl border border-cyan-900/40 bg-cyan-950/20 p-4 text-center">
            <p className="text-xs text-cyan-300">
              Invite friends: Share Room Code <strong className="text-white text-sm tracking-widest">{currentRoom.id}</strong>. When all drivers are ready, host presses Launch!
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Lobby browser & creation screen
  return (
    <div className="flex h-screen w-screen flex-col bg-[#0b0c16] text-white">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-gray-800 bg-[#121424] px-6 py-4">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1.5 text-xs font-semibold hover:bg-gray-700 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Title
          </button>
          <h1 className="text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-pink-500 to-yellow-400">
            HEAD-TO-HEAD MULTIPLAYER LOBBY
          </h1>
        </div>
      </div>

      {errorMessage && (
        <div className="bg-red-950/80 border-b border-red-800 px-6 py-2.5 text-center text-xs font-semibold text-red-200">
          {errorMessage}
        </div>
      )}

      {/* Main Container */}
      <div className="flex flex-1 flex-col lg:flex-row overflow-hidden p-6 gap-6 max-w-6xl mx-auto w-full">
        {/* Left Column: Driver Profile & Host Room */}
        <div className="flex-1 flex flex-col gap-5 overflow-y-auto">
          {/* Driver Profile */}
          <div className="rounded-xl border border-gray-800 bg-[#141628] p-5 shadow-xl">
            <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-400 mb-3">Driver Profile</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-gray-400">Racer Handle</label>
                <input
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-sm font-semibold text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-gray-400">Car Color</label>
                <div className="mt-2 flex gap-2">
                  {CAR_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => setPlayerColor(c.hex)}
                      className={`h-8 w-8 rounded-full border-2 transition ${
                        playerColor === c.hex ? 'border-white scale-110 shadow-lg' : 'border-transparent opacity-70'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={c.name}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Host New Race */}
          <div className="rounded-xl border border-pink-900/40 bg-[#161228] p-5 shadow-xl">
            <h2 className="text-xs font-bold uppercase tracking-wider text-pink-400 mb-3">Host a Grand Prix</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-gray-400">Track Selection</label>
                <select
                  value={selectedTrack.id}
                  onChange={(e) => {
                    const found = DEFAULT_TRACKS.find((t) => t.id === e.target.value);
                    if (found) setSelectedTrack(found);
                  }}
                  className="mt-1 w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white focus:border-pink-400 focus:outline-none"
                >
                  {DEFAULT_TRACKS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.lengthMeters}m · {t.laps} {t.laps === 1 ? 'lap' : 'laps'})
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={handleCreateRoom}
                disabled={isConnecting}
                data-testid="create-room-btn"
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 py-3 text-sm font-bold text-white shadow-lg shadow-pink-500/30 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 transition"
              >
                <Plus className="h-4 w-4" />
                {isConnecting ? 'Creating Room...' : 'Create & Host Race Room'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Join Room / Public Race Rooms */}
        <div className="flex-1 flex flex-col gap-5 overflow-y-auto">
          {/* Join with Room Code */}
          <div className="rounded-xl border border-gray-800 bg-[#141628] p-5 shadow-xl">
            <h2 className="text-xs font-bold uppercase tracking-wider text-yellow-400 mb-3">Join by Code</h2>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="ENTER 5-DIGIT CODE"
                maxLength={5}
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                className="flex-1 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-sm font-mono font-bold tracking-widest text-center text-white uppercase focus:border-yellow-400 focus:outline-none"
              />
              <button
                onClick={() => handleJoinRoom(roomCodeInput)}
                disabled={isConnecting || roomCodeInput.length < 3}
                data-testid="join-code-btn"
                className="rounded-lg bg-yellow-500 px-5 py-2 text-xs font-black text-black hover:bg-yellow-400 disabled:opacity-50 transition"
              >
                Join
              </button>
            </div>
          </div>

          {/* Public Open Rooms List */}
          <div className="flex flex-1 flex-col rounded-xl border border-gray-800 bg-[#141628] p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-300">Live Public Races</h2>
              <button
                onClick={refreshRooms}
                className="text-gray-400 hover:text-white transition"
                title="Refresh rooms"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {publicRooms.length === 0 ? (
                <div className="flex h-36 flex-col items-center justify-center text-center text-xs text-gray-500">
                  <Users className="h-8 w-8 mb-2 opacity-30" />
                  No open public rooms right now.
                  <br />
                  Be the first to create one!
                </div>
              ) : (
                publicRooms.map((room) => (
                  <div
                    key={room.id}
                    className="flex items-center justify-between rounded-lg border border-gray-800/80 bg-gray-900/60 p-3 hover:border-cyan-500/50 transition"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-white">{room.name}</span>
                        <span className="rounded bg-cyan-950 px-1.5 py-0.2 text-[9px] font-mono text-cyan-300">
                          {room.id}
                        </span>
                      </div>
                      <span className="text-[11px] text-gray-400">
                        {room.trackName} · {room.playerCount} drivers
                      </span>
                    </div>

                    <button
                      onClick={() => handleJoinRoom(room.id)}
                      disabled={isConnecting}
                      className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-cyan-400 transition"
                    >
                      Join Race
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
