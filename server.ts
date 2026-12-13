import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { BlackjackRoomManager } from './src/server/roomManager';
import type { ClientMessage, RoomState, ServerMessage } from './src/shared/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

const roomManager = new BlackjackRoomManager();

interface SocketMeta {
  code?: string;
  playerId?: string;
  isAlive: boolean;
}

const socketMeta = new WeakMap<WebSocket, SocketMeta>();
const roomSockets = new Map<string, Set<WebSocket>>();

function sendMessage(ws: WebSocket, msg: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function attachSocketToRoom(ws: WebSocket, code: string, playerId: string) {
  const prev = socketMeta.get(ws);
  if (prev?.code && prev.code !== code) {
    roomSockets.get(prev.code)?.delete(ws);
  }
  socketMeta.set(ws, { code, playerId, isAlive: true });
  let set = roomSockets.get(code);
  if (!set) {
    set = new Set();
    roomSockets.set(code, set);
  }
  set.add(ws);
}

function detachSocketFromRoom(ws: WebSocket) {
  const meta = socketMeta.get(ws);
  if (!meta?.code) return;
  const set = roomSockets.get(meta.code);
  if (set) {
    set.delete(ws);
    if (set.size === 0) {
      roomSockets.delete(meta.code);
    }
  }
  meta.code = undefined;
}

function broadcastRoomState(state: RoomState) {
  const set = roomSockets.get(state.code);
  if (!set) return;
  const payload = JSON.stringify({ type: 'room:state', state } satisfies ServerMessage);
  for (const client of set) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/rooms/:code', (req, res) => {
  const rawCode = String(req.params.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4,10}$/.test(rawCode)) {
    res.status(400).json({ error: 'Code de table invalide.' });
    return;
  }
  const room = roomManager.getRoom(rawCode);
  if (!room) {
    res.status(404).json({ error: 'Table introuvable.' });
    return;
  }
  res.json({
    code: room.code,
    settings: room.settings,
    playerCount: room.players.length,
    phase: room.phase,
    players: room.players.map((p) => ({ name: p.name, connected: p.connected })),
  });
});

async function startServer() {
  const server = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(request.url || '/', 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (process.env.DISABLE_HMR === 'true') {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    socketMeta.set(ws, { isAlive: true });

    ws.on('pong', () => {
      const meta = socketMeta.get(ws);
      if (meta) meta.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        sendMessage(ws, { type: 'room:error', message: 'Requête invalide.' });
        return;
      }

      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
        sendMessage(ws, { type: 'room:error', message: 'Action inconnue.' });
        return;
      }

      try {
        switch (msg.type) {
          case 'room:create': {
            if (!msg.playerId || typeof msg.playerId !== 'string') {
              throw new Error('Identifiant joueur manquant.');
            }
            const state = roomManager.createRoom({
              playerId: msg.playerId,
              playerName: msg.playerName,
              settings: msg.settings,
              customStartingBalance: msg.customStartingBalance,
            });
            attachSocketToRoom(ws, state.code, msg.playerId);
            broadcastRoomState(state);
            break;
          }
          case 'room:join': {
            if (!msg.playerId || typeof msg.playerId !== 'string' || !msg.code) {
              throw new Error('Code de table ou joueur manquant.');
            }
            const state = roomManager.joinRoom({
              code: msg.code,
              playerId: msg.playerId,
              playerName: msg.playerName,
              customStartingBalance: msg.customStartingBalance,
            });
            attachSocketToRoom(ws, state.code, msg.playerId);
            broadcastRoomState(state);
            break;
          }
          case 'room:leave': {
            const updated = roomManager.leaveRoom(msg.code, msg.playerId);
            detachSocketFromRoom(ws);
            sendMessage(ws, { type: 'room:left' });
            if (updated) broadcastRoomState(updated);
            break;
          }
          case 'room:update_balance': {
            const state = roomManager.updateStartingBalance(
              msg.code,
              msg.playerId,
              msg.amount
            );
            broadcastRoomState(state);
            break;
          }
          case 'bet:set': {
            const state = roomManager.setBet(msg.code, msg.playerId, msg.amount);
            broadcastRoomState(state);
            break;
          }
          case 'bet:confirm': {
            const state = roomManager.confirmBet(msg.code, msg.playerId);
            broadcastRoomState(state);
            break;
          }
          case 'round:deal': {
            const state = roomManager.dealRound(msg.code, msg.playerId);
            broadcastRoomState(state);
            break;
          }
          case 'turn:action': {
            const state = roomManager.performAction(
              msg.code,
              msg.playerId,
              msg.action
            );
            broadcastRoomState(state);
            break;
          }
          case 'round:next': {
            const state = roomManager.nextRound(msg.code, msg.playerId);
            broadcastRoomState(state);
            break;
          }
          case 'player:rebuy': {
            const state = roomManager.rebuy(msg.code, msg.playerId, msg.amount);
            broadcastRoomState(state);
            break;
          }
          default: {
            sendMessage(ws, { type: 'room:error', message: 'Action non reconnue.' });
          }
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Une erreur est survenue.';
        sendMessage(ws, { type: 'room:error', message });
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      if (meta?.code && meta.playerId) {
        detachSocketFromRoom(ws);
        const updated = roomManager.markDisconnected(meta.code, meta.playerId);
        if (updated) {
          broadcastRoomState(updated);
        }
      }
    });
  });

  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      const meta = socketMeta.get(client);
      if (meta && !meta.isAlive) {
        client.terminate();
        continue;
      }
      if (meta) meta.isAlive = false;
      client.ping();
    }
  }, 30_000);

  wss.on('close', () => clearInterval(heartbeat));

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Salon 21 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
