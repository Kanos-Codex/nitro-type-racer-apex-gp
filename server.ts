import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import { DEFAULT_TRACKS, SAMPLE_RACE_TEXTS, CustomTrack } from './src/game/racingLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface PlayerState {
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

interface RaceRoom {
  id: string;
  name: string;
  hostId: string;
  track: CustomTrack;
  raceText: string;
  status: 'lobby' | 'countdown' | 'racing' | 'finished';
  countdown: number;
  startTime: number | null;
  players: Map<string, PlayerState>;
  sockets: Map<string, WebSocket>;
  finishCounter: number;
}

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const host = request.headers.host || 'localhost:3000';
  const parsedUrl = new URL(request.url || '', `http://${host}`);
  if (parsedUrl.pathname === '/ws') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  }
});

app.use(express.json());

// In-memory rooms
const rooms = new Map<string, RaceRoom>();

function generateRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function broadcastToRoom(room: RaceRoom, message: object) {
  const payload = JSON.stringify(message);
  for (const client of room.sockets.values()) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

function serializeRoom(room: RaceRoom) {
  return {
    id: room.id,
    name: room.name,
    hostId: room.hostId,
    track: room.track,
    raceText: room.raceText,
    status: room.status,
    countdown: room.countdown,
    playerCount: room.players.size,
    players: Array.from(room.players.values()),
  };
}

// REST API for room listing
app.get('/api/rooms', (req, res) => {
  const roomList = Array.from(rooms.values())
    .filter((r) => r.status === 'lobby' || r.status === 'racing')
    .map((r) => ({
      id: r.id,
      name: r.name,
      trackName: r.track.name,
      playerCount: r.players.size,
      status: r.status,
    }));
  res.json({ rooms: roomList });
});

wss.on('connection', (ws: WebSocket) => {
  let currentRoomId: string | null = null;
  let playerId: string | null = null;

  ws.on('message', (data: string) => {
    try {
      const msg = JSON.parse(data.toString());

      switch (msg.type) {
        case 'create:room': {
          const roomId = generateRoomId();
          playerId = `p-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          currentRoomId = roomId;

          const chosenTrack = msg.track || DEFAULT_TRACKS[0];
          const chosenText = msg.raceText || SAMPLE_RACE_TEXTS[Math.floor(Math.random() * SAMPLE_RACE_TEXTS.length)];

          const newRoom: RaceRoom = {
            id: roomId,
            name: msg.roomName || `Grand Prix #${roomId}`,
            hostId: playerId,
            track: chosenTrack,
            raceText: chosenText,
            status: 'lobby',
            countdown: 3,
            startTime: null,
            players: new Map(),
            sockets: new Map(),
            finishCounter: 0,
          };

          const hostPlayer: PlayerState = {
            id: playerId,
            name: msg.playerName || 'SpeedRacer',
            color: msg.playerColor || '#00f3ff',
            isHost: true,
            isReady: true,
            progress: 0,
            wpm: 0,
            accuracy: 100,
            speedKmH: 0,
            lane: 0,
            nitroActive: false,
            finishTime: null,
            finishRank: null,
          };

          newRoom.players.set(playerId, hostPlayer);
          newRoom.sockets.set(playerId, ws);
          rooms.set(roomId, newRoom);

          ws.send(
            JSON.stringify({
              type: 'room:joined',
              roomId,
              playerId,
              room: serializeRoom(newRoom),
            })
          );
          break;
        }

        case 'join:room': {
          const targetRoom = rooms.get(msg.roomId?.toUpperCase());
          if (!targetRoom) {
            ws.send(JSON.stringify({ type: 'error', message: 'Room not found' }));
            return;
          }
          if (targetRoom.players.size >= 8) {
            ws.send(JSON.stringify({ type: 'error', message: 'Room is full (max 8 racers)' }));
            return;
          }

          playerId = `p-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          currentRoomId = targetRoom.id;

          const newPlayer: PlayerState = {
            id: playerId,
            name: msg.playerName || `Racer ${targetRoom.players.size + 1}`,
            color: msg.playerColor || '#ff007f',
            isHost: false,
            isReady: false,
            progress: 0,
            wpm: 0,
            accuracy: 100,
            speedKmH: 0,
            lane: (targetRoom.players.size % 3) - 1,
            nitroActive: false,
            finishTime: null,
            finishRank: null,
          };

          targetRoom.players.set(playerId, newPlayer);
          targetRoom.sockets.set(playerId, ws);

          ws.send(
            JSON.stringify({
              type: 'room:joined',
              roomId: targetRoom.id,
              playerId,
              room: serializeRoom(targetRoom),
            })
          );

          broadcastToRoom(targetRoom, {
            type: 'room:update',
            room: serializeRoom(targetRoom),
          });
          break;
        }

        case 'player:ready': {
          if (!currentRoomId || !playerId) return;
          const room = rooms.get(currentRoomId);
          if (!room) return;
          const player = room.players.get(playerId);
          if (player) {
            player.isReady = !!msg.ready;
            broadcastToRoom(room, {
              type: 'room:update',
              room: serializeRoom(room),
            });
          }
          break;
        }

        case 'host:start': {
          if (!currentRoomId || !playerId) return;
          const room = rooms.get(currentRoomId);
          if (!room || room.hostId !== playerId) return;

          // Start countdown
          room.status = 'countdown';
          room.countdown = 3;
          broadcastToRoom(room, {
            type: 'race:countdown',
            countdown: room.countdown,
          });

          const timer = setInterval(() => {
            room.countdown -= 1;
            if (room.countdown > 0) {
              broadcastToRoom(room, {
                type: 'race:countdown',
                countdown: room.countdown,
              });
            } else {
              clearInterval(timer);
              room.status = 'racing';
              room.startTime = Date.now();
              room.finishCounter = 0;
              broadcastToRoom(room, {
                type: 'race:start',
                startTime: room.startTime,
              });
            }
          }, 1000);
          break;
        }

        case 'player:typing': {
          if (!currentRoomId || !playerId) return;
          const room = rooms.get(currentRoomId);
          if (!room || room.status !== 'racing') return;

          const player = room.players.get(playerId);
          if (!player) return;

          player.progress = Math.min(1, Math.max(0, msg.progress || 0));
          player.wpm = msg.wpm || 0;
          player.accuracy = msg.accuracy || 100;
          player.speedKmH = msg.speedKmH || 0;
          player.lane = msg.lane ?? player.lane;
          player.nitroActive = !!msg.nitroActive;

          // Check if finished
          if (player.progress >= 1 && !player.finishTime) {
            room.finishCounter += 1;
            player.finishRank = room.finishCounter;
            player.finishTime = Date.now() - (room.startTime || Date.now());

            broadcastToRoom(room, {
              type: 'player:finished',
              playerId,
              rank: player.finishRank,
              finishTime: player.finishTime,
              wpm: player.wpm,
              accuracy: player.accuracy,
            });

            // Check if all players finished
            const allFinished = Array.from(room.players.values()).every((p) => !!p.finishTime);
            if (allFinished) {
              room.status = 'finished';
              broadcastToRoom(room, {
                type: 'race:complete',
                results: Array.from(room.players.values()).sort(
                  (a, b) => (a.finishRank || 999) - (b.finishRank || 999)
                ),
              });
            }
          }

          // Broadcast throttled update
          broadcastToRoom(room, {
            type: 'telemetry:update',
            playerId,
            progress: player.progress,
            wpm: player.wpm,
            accuracy: player.accuracy,
            speedKmH: player.speedKmH,
            lane: player.lane,
            nitroActive: player.nitroActive,
          });
          break;
        }

        case 'chat:emote': {
          if (!currentRoomId || !playerId) return;
          const room = rooms.get(currentRoomId);
          if (!room) return;
          const player = room.players.get(playerId);
          if (player) {
            broadcastToRoom(room, {
              type: 'player:emote',
              playerId,
              playerName: player.name,
              emote: msg.emote,
            });
          }
          break;
        }
      }
    } catch (err) {
      console.error('WebSocket message parsing error:', err);
    }
  });

  ws.on('close', () => {
    if (currentRoomId && playerId) {
      const room = rooms.get(currentRoomId);
      if (room) {
        room.players.delete(playerId);
        room.sockets.delete(playerId);

        if (room.players.size === 0) {
          rooms.delete(currentRoomId);
        } else {
          // If host left, assign new host
          if (room.hostId === playerId) {
            const nextHost = room.players.keys().next().value;
            if (nextHost) {
              room.hostId = nextHost;
              const nextPlayer = room.players.get(nextHost);
              if (nextPlayer) nextPlayer.isHost = true;
            }
          }
          broadcastToRoom(room, {
            type: 'room:update',
            room: serializeRoom(room),
          });
        }
      }
    }
  });
});

async function startServer() {
  const isDev = process.env.NODE_ENV !== 'production';

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Nitro Type Racer full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
