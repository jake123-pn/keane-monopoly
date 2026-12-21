import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { TOKEN_OPTIONS, TURN_TIME_LIMIT_SECONDS } from './src/game/boardData';
import {
  acceptTrade,
  applyDiceRoll,
  buildHouse,
  buyProperty,
  createInitialGameState,
  declareBankruptcy,
  endTurn,
  getCurrentPlayer,
  isPlayersTurnToManage,
  mortgageProperty,
  passAuction,
  payJailBail,
  placeAuctionBid,
  proposeTrade,
  rejectTrade,
  resolvePendingCard,
  resolveTurnTimeout,
  rollDicePair,
  sellHouse,
  settleDebt,
  skipPropertyWithoutAuction,
  startAuction,
  unmortgageProperty,
  useJailFreeCard,
} from './src/game/rules';
import {
  ClientToServerMessage,
  RoomMember,
  ServerToClientMessage,
} from './src/game/multiplayerTypes';
import { GameState, PlayerSetupConfig, TokenId } from './src/game/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const VALID_TOKENS = new Set<string>(TOKEN_OPTIONS.map((t) => t.id));
const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
const MAX_ROOM_SIZE = 4;
const IDLE_ROOM_MS = 1000 * 60 * 60 * 2; // 2 hours

interface RoomClient {
  ws: WebSocket;
  member: RoomMember;
}

interface Room {
  code: string;
  hostPeerId: string;
  clients: Map<string, RoomClient>;
  started: boolean;
  gameState: GameState | null;
  lastActiveAt: number;
  lastRollTrigger: number;
  turnDeadlineAt: number | null;
}

const rooms = new Map<string, Room>();

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 16);
  return cleaned || fallback;
}

function sanitizeToken(raw: unknown): TokenId {
  if (typeof raw === 'string' && VALID_TOKENS.has(raw)) {
    return raw as TokenId;
  }
  return 'matatu';
}

function sanitizeColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9A-Fa-f]{6}$/.test(raw)) {
    return raw;
  }
  return fallback;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += chars[bytes[i] % chars.length];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function sendJson(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function getActiveActorKey(state: GameState | null): string | null {
  if (!state || state.phase === 'gameover') return null;
  const pd = state.pendingDecision;
  if (pd?.type === 'auction') {
    return `auc:${pd.activePlayerIds[pd.currentBidderIndex]}`;
  }
  if (pd?.type === 'trade') {
    return `trade:${pd.offer.toPlayerId}`;
  }
  if (pd?.type === 'debt') {
    return `debt:${pd.playerId}`;
  }
  if (pd?.type === 'buy') {
    return `buy:${pd.playerId}`;
  }
  if (pd?.type === 'card') {
    return `card:${pd.playerId}`;
  }
  return `turn:${state.turnNumber}:${state.currentPlayerIndex}:${state.phase}:${state.rolledDoubles ? 'd' : 'n'}`;
}

function resetTurnDeadline(room: Room): void {
  if (!room.started || !room.gameState || room.gameState.phase === 'gameover') {
    room.turnDeadlineAt = null;
    return;
  }
  room.turnDeadlineAt = Date.now() + TURN_TIME_LIMIT_SECONDS * 1000;
}

function broadcastRoom(room: Room, excludePeerId?: string): void {
  const members = Array.from(room.clients.values()).map((c) => c.member);
  const payload: ServerToClientMessage = {
    type: 'room_update',
    code: room.code,
    hostPeerId: room.hostPeerId,
    members,
    gameState: room.gameState,
    started: room.started,
    lastRollTrigger: room.lastRollTrigger,
    turnDeadlineAt: room.turnDeadlineAt,
    turnDurationSeconds: TURN_TIME_LIMIT_SECONDS,
  };
  for (const [pid, client] of room.clients.entries()) {
    if (excludePeerId && pid === excludePeerId) continue;
    sendJson(client.ws, payload);
  }
}

function removeFromRoom(peerId: string, room: Room): void {
  room.clients.delete(peerId);
  if (room.clients.size === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostPeerId === peerId) {
    room.hostPeerId = Array.from(room.clients.keys())[0];
  }
  room.lastActiveAt = Date.now();
  broadcastRoom(room);
}

// Periodically reap idle rooms
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.clients.size === 0 || now - room.lastActiveAt > IDLE_ROOM_MS) {
      rooms.delete(code);
    }
  }
}, 60 * 1000).unref();

// Authoritative 30-second turn countdown enforcement
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (
      !room.started ||
      !room.gameState ||
      room.gameState.phase === 'gameover' ||
      room.turnDeadlineAt === null
    ) {
      continue;
    }
    if (now >= room.turnDeadlineAt) {
      const next = resolveTurnTimeout(room.gameState);
      room.gameState = next;
      room.lastActiveAt = now;
      resetTurnDeadline(room);
      broadcastRoom(room);
    }
  }
}, 250).unref();

function buildRoomGameState(room: Room): GameState {
  const members = Array.from(room.clients.values()).map((c) => c.member);
  const configs: PlayerSetupConfig[] = members.map((m) => ({
    name: m.name,
    token: m.token,
    color: m.color,
    isAI: false,
  }));
  const state = createInitialGameState(configs);
  // Align player IDs with stable room member playerIds
  state.players.forEach((p, idx) => {
    p.id = members[idx].playerId;
  });
  return state;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', activeRooms: rooms.size });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.resolve(distDir, 'index.html');
      if (indexHtml.startsWith(distDir + path.sep) && fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 64 * 1024,
  });

  wss.on('connection', (ws) => {
    const peerId = `peer_${crypto.randomBytes(8).toString('hex')}`;
    let currentRoom: Room | null = null;
    let currentMember: RoomMember | null = null;

    ws.on('message', (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientToServerMessage;
      } catch {
        sendJson(ws, { type: 'error', message: 'Invalid message format.' });
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'create_room') {
        if (currentRoom) removeFromRoom(peerId, currentRoom);
        const code = generateRoomCode();
        const playerId = 'p1';
        const token = sanitizeToken(msg.token);
        const defaultColor =
          TOKEN_OPTIONS.find((t) => t.id === token)?.defaultColor || '#D9382E';
        const member: RoomMember = {
          peerId,
          playerId,
          name: sanitizeName(msg.name, 'Host'),
          token,
          color: sanitizeColor(msg.color, defaultColor),
          connected: true,
          micOn: false,
          speaking: false,
        };
        const room: Room = {
          code,
          hostPeerId: peerId,
          clients: new Map([[peerId, { ws, member }]]),
          started: false,
          gameState: null,
          lastActiveAt: Date.now(),
          lastRollTrigger: 0,
          turnDeadlineAt: null,
        };
        rooms.set(code, room);
        currentRoom = room;
        currentMember = member;

        sendJson(ws, {
          type: 'room_joined',
          code,
          peerId,
          playerId,
          hostPeerId: room.hostPeerId,
          members: [member],
          gameState: null,
          started: false,
          turnDeadlineAt: null,
          turnDurationSeconds: TURN_TIME_LIMIT_SECONDS,
        });
        return;
      }

      if (msg.type === 'join_room') {
        const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
        if (!ROOM_CODE_RE.test(code)) {
          sendJson(ws, { type: 'error', message: 'Enter a valid 4–8 character room code.' });
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'error', message: `Room ${code} was not found.` });
          return;
        }
        if (room.started) {
          sendJson(ws, { type: 'error', message: `Room ${code} has already started.` });
          return;
        }
        if (room.clients.size >= MAX_ROOM_SIZE) {
          sendJson(ws, { type: 'error', message: `Room ${code} is full (max 4 players).` });
          return;
        }
        if (currentRoom) removeFromRoom(peerId, currentRoom);

        const existingIds = new Set(
          Array.from(room.clients.values()).map((c) => c.member.playerId)
        );
        let playerId = 'p1';
        for (let i = 1; i <= MAX_ROOM_SIZE; i++) {
          if (!existingIds.has(`p${i}`)) {
            playerId = `p${i}`;
            break;
          }
        }
        const token = sanitizeToken(msg.token);
        const palette = ['#D9382E', '#2570D8', '#229A4B', '#E08A1E'];
        const fallbackColor = palette[(Number(playerId.slice(1)) - 1) % palette.length];
        const member: RoomMember = {
          peerId,
          playerId,
          name: sanitizeName(msg.name, `Player ${playerId.slice(1)}`),
          token,
          color: sanitizeColor(msg.color, fallbackColor),
          connected: true,
          micOn: false,
          speaking: false,
        };
        room.clients.set(peerId, { ws, member });
        room.lastActiveAt = Date.now();
        currentRoom = room;
        currentMember = member;

        const members = Array.from(room.clients.values()).map((c) => c.member);
        sendJson(ws, {
          type: 'room_joined',
          code: room.code,
          peerId,
          playerId,
          hostPeerId: room.hostPeerId,
          members,
          gameState: room.gameState,
          started: room.started,
          turnDeadlineAt: room.turnDeadlineAt,
          turnDurationSeconds: TURN_TIME_LIMIT_SECONDS,
        });
        broadcastRoom(room, peerId);
        return;
      }

      if (msg.type === 'leave_room') {
        if (currentRoom) {
          removeFromRoom(peerId, currentRoom);
          currentRoom = null;
          currentMember = null;
        }
        return;
      }

      if (!currentRoom || !currentMember) return;
      currentRoom.lastActiveAt = Date.now();

      if (msg.type === 'voice_state') {
        currentMember.micOn = Boolean(msg.micOn);
        currentMember.speaking = Boolean(msg.speaking) && currentMember.micOn;
        const payload: ServerToClientMessage = {
          type: 'voice_state',
          peerId,
          micOn: currentMember.micOn,
          speaking: currentMember.speaking,
        };
        for (const [pid, client] of currentRoom.clients.entries()) {
          if (pid !== peerId) sendJson(client.ws, payload);
        }
        return;
      }

      if (msg.type === 'rtc_signal') {
        if (
          typeof msg.toPeerId !== 'string' ||
          !msg.signal ||
          typeof msg.signal !== 'object' ||
          Array.isArray(msg.signal)
        ) {
          return;
        }
        const target = currentRoom.clients.get(msg.toPeerId);
        if (target) {
          sendJson(target.ws, {
            type: 'rtc_signal',
            fromPeerId: peerId,
            signal: msg.signal,
          });
        }
        return;
      }

      if (msg.type === 'start_game') {
        if (currentRoom.hostPeerId !== peerId) {
          sendJson(ws, { type: 'error', message: 'Only the host can start the game.' });
          return;
        }
        if (currentRoom.clients.size < 2) {
          sendJson(ws, {
            type: 'error',
            message: 'Share the room code so at least 2 friends join first.',
          });
          return;
        }
        currentRoom.started = true;
        currentRoom.gameState = buildRoomGameState(currentRoom);
        resetTurnDeadline(currentRoom);
        broadcastRoom(currentRoom);
        return;
      }

      if (msg.type === 'action' && currentRoom.started && currentRoom.gameState) {
        const state = currentRoom.gameState;
        const act = msg.action;
        const actorId = currentMember.playerId;
        const currentP = getCurrentPlayer(state);
        const pd = state.pendingDecision;

        let next: GameState = state;

        switch (act.type) {
          case 'restart':
            if (currentRoom.hostPeerId === peerId) {
              next = buildRoomGameState(currentRoom);
            }
            break;
          case 'roll':
            if (currentP.id === actorId && state.phase === 'roll' && !pd) {
              const dice = rollDicePair();
              next = applyDiceRoll(state, dice);
              currentRoom.lastRollTrigger += 1;
            }
            break;
          case 'endTurn':
            if (currentP.id === actorId && state.phase === 'endTurn' && !pd) {
              next = endTurn(state);
            }
            break;
          case 'buy':
            if (pd?.type === 'buy' && pd.playerId === actorId) {
              next = buyProperty(state);
            }
            break;
          case 'auction':
            if (pd?.type === 'buy' && pd.playerId === actorId) {
              next = startAuction(state);
            }
            break;
          case 'declineBuy':
            if (pd?.type === 'buy' && pd.playerId === actorId) {
              next = skipPropertyWithoutAuction(state);
            }
            break;
          case 'bid':
            if (
              pd?.type === 'auction' &&
              pd.activePlayerIds[pd.currentBidderIndex] === actorId &&
              typeof act.amount === 'number' &&
              Number.isFinite(act.amount)
            ) {
              next = placeAuctionBid(state, actorId, Math.floor(act.amount));
            }
            break;
          case 'passAuction':
            if (
              pd?.type === 'auction' &&
              pd.activePlayerIds[pd.currentBidderIndex] === actorId
            ) {
              next = passAuction(state, actorId);
            }
            break;
          case 'resolveCard':
            if (pd?.type === 'card' && pd.playerId === actorId) {
              next = resolvePendingCard(state);
            }
            break;
          case 'payBail':
            if (currentP.id === actorId && state.phase === 'roll') {
              next = payJailBail(state, actorId);
            }
            break;
          case 'useJailCard':
            if (currentP.id === actorId && state.phase === 'roll') {
              next = useJailFreeCard(state, actorId);
            }
            break;
          case 'buildHouse':
            if (!isPlayersTurnToManage(actorId, state)) {
              sendJson(ws, { type: 'error', message: 'Wait for your turn to build.' });
              break;
            }
            if (typeof act.spaceIndex === 'number' && Number.isInteger(act.spaceIndex)) {
              next = buildHouse(state, actorId, act.spaceIndex);
            }
            break;
          case 'sellHouse':
            if (!isPlayersTurnToManage(actorId, state)) {
              sendJson(ws, { type: 'error', message: 'Wait for your turn to sell.' });
              break;
            }
            if (typeof act.spaceIndex === 'number' && Number.isInteger(act.spaceIndex)) {
              next = sellHouse(state, actorId, act.spaceIndex);
            }
            break;
          case 'mortgage':
            if (!isPlayersTurnToManage(actorId, state)) {
              sendJson(ws, { type: 'error', message: 'Wait for your turn to mortgage.' });
              break;
            }
            if (typeof act.spaceIndex === 'number' && Number.isInteger(act.spaceIndex)) {
              next = mortgageProperty(state, actorId, act.spaceIndex);
            }
            break;
          case 'unmortgage':
            if (!isPlayersTurnToManage(actorId, state)) {
              sendJson(ws, { type: 'error', message: 'Wait for your turn to redeem.' });
              break;
            }
            if (typeof act.spaceIndex === 'number' && Number.isInteger(act.spaceIndex)) {
              next = unmortgageProperty(state, actorId, act.spaceIndex);
            }
            break;
          case 'settleDebt':
            if (pd?.type === 'debt' && pd.playerId === actorId) {
              next = settleDebt(state);
            }
            break;
          case 'bankrupt':
            if (pd?.type === 'debt' && pd.playerId === actorId) {
              next = declareBankruptcy(state, actorId, pd.creditorId);
            }
            break;
          case 'proposeTrade':
            if (!isPlayersTurnToManage(actorId, state)) {
              sendJson(ws, { type: 'error', message: 'Wait for your turn to trade.' });
              break;
            }
            if (
              !pd &&
              act.offer &&
              act.offer.fromPlayerId === actorId &&
              typeof act.offer.toPlayerId === 'string' &&
              act.offer.toPlayerId !== actorId
            ) {
              next = proposeTrade(state, {
                id: `tr_${Date.now()}`,
                fromPlayerId: actorId,
                toPlayerId: act.offer.toPlayerId,
                offerCash: Math.max(0, Math.floor(Number(act.offer.offerCash) || 0)),
                requestCash: Math.max(0, Math.floor(Number(act.offer.requestCash) || 0)),
                offerProperties: Array.isArray(act.offer.offerProperties)
                  ? act.offer.offerProperties
                      .filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 40)
                      .slice(0, 28)
                  : [],
                requestProperties: Array.isArray(act.offer.requestProperties)
                  ? act.offer.requestProperties
                      .filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 40)
                      .slice(0, 28)
                  : [],
              });
            }
            break;
          case 'acceptTrade':
            if (pd?.type === 'trade' && pd.offer.toPlayerId === actorId) {
              next = acceptTrade(state);
            }
            break;
          case 'rejectTrade':
            if (pd?.type === 'trade' && pd.offer.toPlayerId === actorId) {
              next = rejectTrade(state);
            }
            break;
        }

        if (next !== state) {
          const prevActorKey = getActiveActorKey(state);
          const nextActorKey = getActiveActorKey(next);
          currentRoom.gameState = next;
          if (act.type === 'restart' || next.phase === 'gameover') {
            resetTurnDeadline(currentRoom);
          } else if (prevActorKey !== nextActorKey) {
            const isSameTurnPhaseShift =
              act.type === 'roll' &&
              !next.rolledDoubles &&
              next.currentPlayerIndex === state.currentPlayerIndex;
            if (isSameTurnPhaseShift && currentRoom.turnDeadlineAt !== null) {
              // Give a small grace window for the roll/hop animation without resetting the full 30s limit
              const minRemaining = 8000;
              const remaining = currentRoom.turnDeadlineAt - Date.now();
              currentRoom.turnDeadlineAt =
                Date.now() +
                Math.min(
                  TURN_TIME_LIMIT_SECONDS * 1000,
                  Math.max(remaining + 2500, minRemaining)
                );
            } else {
              resetTurnDeadline(currentRoom);
            }
          }
          broadcastRoom(currentRoom);
        }
      }
    });

    ws.on('close', () => {
      if (currentRoom) {
        removeFromRoom(peerId, currentRoom);
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Keane Monopoly Business server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
