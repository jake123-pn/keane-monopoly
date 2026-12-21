import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AuctionModal,
  BuyPropertyModal,
  CardModal,
  DebtModal,
  IncomingTradeModal,
  ManagePropertiesModal,
  PauseModal,
  PropertyInspectorModal,
  TradeModal,
  VictoryModal,
} from './components/ActionModals';
import { Board } from './components/Board';
import { GameControlsDeck, ManageTab } from './components/GameControlsDeck';
import { TitleScreen } from './components/TitleScreen';
import {
  isMuted,
  playCardFlip,
  playCashIn,
  playCashOut,
  playDiceRoll,
  playJailClang,
  playPropertyBuy,
  playStepHop,
  playVictoryFanfare,
  setMuted,
} from './game/audio';
import { TOKEN_OPTIONS, TURN_TIME_LIMIT_SECONDS } from './game/boardData';
import {
  ClientToServerMessage,
  MultiplayerAction,
  RoomMember,
  ServerToClientMessage,
} from './game/multiplayerTypes';
import {
  clearSavedGame,
  loadBestNetWorth,
  loadMutedPref,
  loadSavedGame,
  saveBestNetWorth,
  saveGame,
  saveMutedPref,
} from './game/persistence';
import {
  acceptTrade,
  applyDiceRoll,
  buildEndSnapshot,
  buildHouse,
  buyProperty,
  createInitialGameState,
  decideAIAction,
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
} from './game/rules';
import {
  GameEndSnapshot,
  GameState,
  PlayerSetupConfig,
  TokenId,
  TradeOffer,
} from './game/types';
import { VoiceChatManager } from './game/voiceChat';
import { X } from 'lucide-react';

type ScreenMode = 'title' | 'playing' | 'paused' | 'gameover';

const DEFAULT_CONFIG: PlayerSetupConfig[] = [
  { name: 'Keane', token: TOKEN_OPTIONS[0].id, color: '#DC2626', isAI: false },
  { name: 'Alfred', token: TOKEN_OPTIONS[1].id, color: '#2563EB', isAI: true },
];

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [lastConfig, setLastConfig] = useState<PlayerSetupConfig[]>(DEFAULT_CONFIG);
  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialGameState(DEFAULT_CONFIG)
  );
  const [endSnapshot, setEndSnapshot] = useState<GameEndSnapshot | null>(null);
  const [bestNetWorth, setBestNetWorth] = useState<number>(() => loadBestNetWorth());
  const [hasSavedGame, setHasSavedGame] = useState<boolean>(() => Boolean(loadSavedGame()));
  const [muted, setMutedState] = useState<boolean>(() => {
    const initial = loadMutedPref();
    setMuted(initial);
    return initial;
  });

  // Online room & voice state
  const [initialRoomCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().slice(0, 8);
  });
  const [onlineRoom, setOnlineRoom] = useState<{
    code: string;
    hostPeerId: string;
    myPeerId: string;
    myPlayerId: string;
    members: RoomMember[];
    error: string | null;
    connecting: boolean;
  } | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Animations & overlays
  const [diceRolling, setDiceRolling] = useState(false);
  const [displayDice, setDisplayDice] = useState<[number, number]>(() => gameState.lastDice);
  const [rollTrigger, setRollTrigger] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [hoppingPlayerId, setHoppingPlayerId] = useState<string | null>(null);
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const [inspectedSpace, setInspectedSpace] = useState<number | null>(null);
  const [manageTab, setManageTab] = useState<ManageTab | null>(null);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [serverTurnDeadlineAt, setServerTurnDeadlineAt] = useState<number | null>(null);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(TURN_TIME_LIMIT_SECONDS);
  const lastActorKeyRef = useRef<string>('');
  const localDeadlineRef = useRef<number | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const voiceRef = useRef<VoiceChatManager | null>(null);
  const timersRef = useRef<number[]>([]);
  const lastRollTriggerRef = useRef<number>(0);
  const gameStateRef = useRef<GameState>(gameState);
  const pendingMoveRef = useRef<{
    moverId: string;
    startPos: number;
    steps: number;
    movedForward: boolean;
    wasInJail: boolean;
    prevCash: number;
    nextState: GameState;
  } | null>(null);

  useEffect(() => {
    gameStateRef.current = gameState;
    if (!diceRolling && !isAnimating) {
      setDisplayDice(gameState.lastDice);
    }
  }, [gameState, diceRolling, isAnimating]);

  const isOnline = Boolean(onlineRoom);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    const id = window.setTimeout(() => setToastMsg(null), 2800);
    timersRef.current.push(id);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const sendWs = useCallback((msg: ClientToServerMessage) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const ensureVoice = useCallback(() => {
    if (voiceRef.current) return voiceRef.current;
    const manager = new VoiceChatManager({
      onSignal: (toPeerId, signal) => {
        sendWs({ type: 'rtc_signal', toPeerId, signal });
      },
      onVoiceState: (isOn, speaking) => {
        setMicOn(isOn);
        setLocalSpeaking(speaking);
        sendWs({ type: 'voice_state', micOn: isOn, speaking });
      },
      onError: (message) => {
        setMicError(message);
        showToast(message);
      },
    });
    voiceRef.current = manager;
    return manager;
  }, [sendWs, showToast]);

  const ensureSocket = useCallback((): Promise<WebSocket> => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      return Promise.resolve(wsRef.current);
    }
    return new Promise((resolve, reject) => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => resolve(ws);
      ws.onerror = () => {
        showToast('Could not connect to multiplayer server.');
        reject(new Error('WebSocket error'));
      };

      ws.onmessage = (event) => {
        let msg: ServerToClientMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerToClientMessage;
        } catch {
          return;
        }

        if (msg.type === 'error') {
          setOnlineRoom((prev) => (prev ? { ...prev, error: msg.message } : prev));
          showToast(msg.message);
          return;
        }

        if (msg.type === 'room_joined') {
          setMicError(null);
          setOnlineRoom({
            code: msg.code,
            hostPeerId: msg.hostPeerId,
            myPeerId: msg.peerId,
            myPlayerId: msg.playerId,
            members: msg.members,
            error: null,
            connecting: false,
          });
          ensureVoice().connectToPeers(
            msg.members.map((m) => m.peerId),
            msg.peerId
          );
          if (msg.started && msg.gameState) {
            setGameState(msg.gameState);
            setServerTurnDeadlineAt(msg.turnDeadlineAt ?? null);
            setScreen('playing');
          }
          return;
        }

        if (msg.type === 'room_update') {
          setOnlineRoom((prev) => {
            if (!prev) return prev;
            ensureVoice().connectToPeers(
              msg.members.map((m) => m.peerId),
              prev.myPeerId
            );
            return {
              ...prev,
              code: msg.code,
              hostPeerId: msg.hostPeerId,
              members: msg.members,
              error: null,
            };
          });
          if (msg.started && msg.gameState) {
            const incoming = msg.gameState;
            setServerTurnDeadlineAt(msg.turnDeadlineAt ?? null);
            if (
              typeof msg.lastRollTrigger === 'number' &&
              msg.lastRollTrigger !== lastRollTriggerRef.current
            ) {
              lastRollTriggerRef.current = msg.lastRollTrigger;
              const prevState = gameStateRef.current;
              const moverPrev = getCurrentPlayer(prevState);
              const moverNext = incoming.players.find((p) => p.id === moverPrev.id);
              const steps = incoming.lastDice[0] + incoming.lastDice[1];
              const movedForward =
                Boolean(moverNext) &&
                !moverNext!.inJail &&
                moverNext!.position !== moverPrev.position &&
                steps > 0;

              pendingMoveRef.current = {
                moverId: moverPrev.id,
                startPos: moverPrev.position,
                steps,
                movedForward,
                wasInJail: moverPrev.inJail,
                prevCash: moverPrev.cash,
                nextState: incoming,
              };

              setIsAnimating(true);
              setDiceRolling(true);
              setDisplayDice(incoming.lastDice);
              setRollTrigger((n) => n + 1);
              playDiceRoll();
            } else {
              setGameState(incoming);
            }
            setScreen((prev) =>
              prev === 'title' || (prev === 'gameover' && incoming.phase !== 'gameover')
                ? 'playing'
                : prev
            );
          }
          return;
        }

        if (msg.type === 'rtc_signal') {
          ensureVoice().handleSignal(msg.fromPeerId, msg.signal);
          return;
        }

        if (msg.type === 'voice_state') {
          setOnlineRoom((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              members: prev.members.map((m) =>
                m.peerId === msg.peerId
                  ? { ...m, micOn: msg.micOn, speaking: msg.speaking }
                  : m
              ),
            };
          });
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
      };
    });
  }, [ensureVoice, showToast]);

  useEffect(() => {
    return () => {
      clearTimers();
      voiceRef.current?.dispose();
      wsRef.current?.close();
    };
  }, [clearTimers]);

  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  // Save only local offline games
  useEffect(() => {
    if (!isOnline && (screen === 'playing' || screen === 'paused')) {
      saveGame(gameState);
      setHasSavedGame(true);
    }
  }, [gameState, isOnline, screen]);

  // Gameover transition
  useEffect(() => {
    if (gameState.phase === 'gameover' && screen === 'playing') {
      const snap = buildEndSnapshot(gameState);
      setEndSnapshot(snap);
      saveBestNetWorth(snap.winnerNetWorth);
      setBestNetWorth(loadBestNetWorth());
      if (!isOnline) {
        clearSavedGame();
        setHasSavedGame(false);
      }
      playVictoryFanfare();
      setScreen('gameover');
    }
  }, [gameState, isOnline, screen]);

  const handleToggleMute = useCallback(() => {
    const next = !isMuted();
    setMuted(next);
    saveMutedPref(next);
    setMutedState(next);
  }, []);

  const handleToggleMic = useCallback(async () => {
    if (!onlineRoom) {
      showToast('Create or join an Online + Mic room to talk with friends!');
      return;
    }
    setMicError(null);
    await ensureVoice().toggleMic();
  }, [ensureVoice, onlineRoom, showToast]);

  const handleCreateRoom = useCallback(
    async (name: string, token: TokenId, color: string) => {
      try {
        const ws = await ensureSocket();
        ws.send(JSON.stringify({ type: 'create_room', name, token, color }));
      } catch {
        // Error toast already shown
      }
    },
    [ensureSocket]
  );

  const handleJoinRoom = useCallback(
    async (code: string, name: string, token: TokenId, color: string) => {
      try {
        const ws = await ensureSocket();
        ws.send(JSON.stringify({ type: 'join_room', code, name, token, color }));
      } catch {
        // Error toast already shown
      }
    },
    [ensureSocket]
  );

  const handleLeaveRoom = useCallback(() => {
    sendWs({ type: 'leave_room' });
    voiceRef.current?.dispose();
    voiceRef.current = null;
    setMicOn(false);
    setLocalSpeaking(false);
    setOnlineRoom(null);
    setServerTurnDeadlineAt(null);
    setScreen('title');
  }, [sendWs]);

  const handleStartOnlineGame = useCallback(() => {
    sendWs({ type: 'start_game' });
  }, [sendWs]);

  const dispatchOnlineAction = useCallback(
    (action: MultiplayerAction) => {
      sendWs({ type: 'action', action });
    },
    [sendWs]
  );

  const handleStartLocalGame = useCallback(
    (configs: PlayerSetupConfig[]) => {
      clearTimers();
      setLastConfig(configs);
      const fresh = createInitialGameState(configs);
      setGameState(fresh);
      setDisplayPositions({});
      setEndSnapshot(null);
      setInspectedSpace(null);
      setManageTab(null);
      setTradeOpen(false);
      setLogOpen(false);
      setIsAnimating(false);
      setDiceRolling(false);
      setServerTurnDeadlineAt(null);
      localDeadlineRef.current = Date.now() + TURN_TIME_LIMIT_SECONDS * 1000;
      lastActorKeyRef.current = '';
      setTurnSecondsLeft(TURN_TIME_LIMIT_SECONDS);
      setScreen('playing');
    },
    [clearTimers]
  );

  const autostartedRef = useRef(false);
  useEffect(() => {
    if (autostartedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      autostartedRef.current = true;
      handleStartLocalGame(DEFAULT_CONFIG);
    }
  }, [handleStartLocalGame]);

  const handleResumeSaved = useCallback(() => {
    const saved = loadSavedGame();
    if (!saved) return;
    clearTimers();
    setGameState(saved);
    setDisplayPositions({});
    setScreen(saved.phase === 'gameover' ? 'gameover' : 'playing');
  }, [clearTimers]);

  const handleRoll = useCallback(() => {
    if (screen !== 'playing' || isAnimating || gameState.phase !== 'roll' || gameState.pendingDecision) {
      return;
    }
    if (isOnline) {
      dispatchOnlineAction({ type: 'roll' });
      return;
    }

    const player = getCurrentPlayer(gameState);
    const dice = rollDicePair();
    const startPos = player.position;
    const nextState = applyDiceRoll(gameState, dice);
    const updatedPlayer = nextState.players.find((p) => p.id === player.id)!;
    const movedForward =
      !updatedPlayer.inJail && updatedPlayer.position !== startPos;

    pendingMoveRef.current = {
      moverId: player.id,
      startPos,
      steps: dice[0] + dice[1],
      movedForward,
      wasInJail: player.inJail,
      prevCash: player.cash,
      nextState,
    };

    setIsAnimating(true);
    setDiceRolling(true);
    setDisplayDice(dice);
    setRollTrigger((n) => n + 1);
    playDiceRoll();
  }, [dispatchOnlineAction, gameState, isAnimating, isOnline, screen]);

  const handleRollComplete = useCallback(() => {
    setDiceRolling(false);
    const move = pendingMoveRef.current;
    pendingMoveRef.current = null;
    if (!move) {
      setIsAnimating(false);
      return;
    }

    const updatedPlayer = move.nextState.players.find((p) => p.id === move.moverId);
    if (!move.movedForward || !updatedPlayer) {
      if (updatedPlayer?.inJail && !move.wasInJail) playJailClang();
      setGameState(move.nextState);
      setIsAnimating(false);
      return;
    }

    const hopDelay = 280;
    for (let i = 1; i <= move.steps; i++) {
      const intermediate = (move.startPos + i) % 40;
      const t = window.setTimeout(() => {
        setHoppingPlayerId(move.moverId);
        setDisplayPositions((prev) => ({
          ...prev,
          [move.moverId]: intermediate,
        }));
        playStepHop();
      }, i * hopDelay);
      timersRef.current.push(t);
    }

    const finishTimer = window.setTimeout(() => {
      setHoppingPlayerId(null);
      setDisplayPositions((prev) => {
        const copy = { ...prev };
        delete copy[move.moverId];
        return copy;
      });

      if (move.nextState.pendingDecision?.type === 'card') playCardFlip();
      else if (updatedPlayer.inJail) playJailClang();
      else if (updatedPlayer.cash > move.prevCash) playCashIn();
      else if (updatedPlayer.cash < move.prevCash) playCashOut();

      setGameState(move.nextState);
      setIsAnimating(false);
    }, move.steps * hopDelay + 320);
    timersRef.current.push(finishTimer);
  }, []);

  const handleEndTurn = useCallback(() => {
    if (screen !== 'playing' || isAnimating || gameState.phase !== 'endTurn' || gameState.pendingDecision) return;
    if (isOnline) dispatchOnlineAction({ type: 'endTurn' });
    else setGameState((prev) => endTurn(prev));
  }, [dispatchOnlineAction, gameState.pendingDecision, gameState.phase, isAnimating, isOnline, screen]);

  const handleBuy = useCallback(() => {
    playPropertyBuy();
    if (isOnline) dispatchOnlineAction({ type: 'buy' });
    else setGameState((prev) => buyProperty(prev));
  }, [dispatchOnlineAction, isOnline]);

  const handleStartAuction = useCallback(() => {
    if (isOnline) dispatchOnlineAction({ type: 'auction' });
    else setGameState((prev) => startAuction(prev));
  }, [dispatchOnlineAction, isOnline]);

  const handleDeclineBuy = useCallback(() => {
    if (isOnline) dispatchOnlineAction({ type: 'declineBuy' });
    else setGameState((prev) => skipPropertyWithoutAuction(prev));
  }, [dispatchOnlineAction, isOnline]);

  const handleAuctionBid = useCallback(
    (playerId: string, amount: number) => {
      if (isOnline) dispatchOnlineAction({ type: 'bid', amount });
      else setGameState((prev) => placeAuctionBid(prev, playerId, amount));
    },
    [dispatchOnlineAction, isOnline]
  );

  const handleAuctionPass = useCallback(
    (playerId: string) => {
      if (isOnline) dispatchOnlineAction({ type: 'passAuction' });
      else setGameState((prev) => passAuction(prev, playerId));
    },
    [dispatchOnlineAction, isOnline]
  );

  const handleResolveCard = useCallback(() => {
    if (isOnline) {
      dispatchOnlineAction({ type: 'resolveCard' });
      return;
    }
    setGameState((prev) => {
      const next = resolvePendingCard(prev);
      const cur = getCurrentPlayer(prev);
      const nxt = getCurrentPlayer(next);
      if (nxt.inJail && !cur.inJail) playJailClang();
      else if (nxt.cash > cur.cash) playCashIn();
      else if (nxt.cash < cur.cash) playCashOut();
      return next;
    });
  }, [dispatchOnlineAction, isOnline]);

  const handlePayBail = useCallback(() => {
    playCashOut();
    if (isOnline) dispatchOnlineAction({ type: 'payBail' });
    else {
      const cur = getCurrentPlayer(gameState);
      setGameState((prev) => payJailBail(prev, cur.id));
    }
  }, [dispatchOnlineAction, gameState, isOnline]);

  const handleUseJailCard = useCallback(() => {
    playCardFlip();
    if (isOnline) dispatchOnlineAction({ type: 'useJailCard' });
    else {
      const cur = getCurrentPlayer(gameState);
      setGameState((prev) => useJailFreeCard(prev, cur.id));
    }
  }, [dispatchOnlineAction, gameState, isOnline]);

  const handleBuild = useCallback(
    (spaceIndex: number) => {
      const actor = isOnline
        ? onlineRoom?.myPlayerId ?? ''
        : getCurrentPlayer(gameState).id;
      if (!isPlayersTurnToManage(actor, gameState)) {
        showToast('Wait for your turn to build.');
        return;
      }
      playPropertyBuy();
      if (isOnline) dispatchOnlineAction({ type: 'buildHouse', spaceIndex });
      else {
        setGameState((prev) => buildHouse(prev, actor, spaceIndex));
      }
    },
    [dispatchOnlineAction, gameState, isOnline, onlineRoom?.myPlayerId, showToast]
  );

  const handleSell = useCallback(
    (spaceIndex: number) => {
      const actor = isOnline
        ? onlineRoom?.myPlayerId ?? ''
        : getCurrentPlayer(gameState).id;
      if (!isPlayersTurnToManage(actor, gameState)) {
        showToast('Wait for your turn to sell.');
        return;
      }
      playCashIn();
      if (isOnline) dispatchOnlineAction({ type: 'sellHouse', spaceIndex });
      else {
        setGameState((prev) => sellHouse(prev, actor, spaceIndex));
      }
    },
    [dispatchOnlineAction, gameState, isOnline, onlineRoom?.myPlayerId, showToast]
  );

  const handleMortgage = useCallback(
    (spaceIndex: number) => {
      const actor = isOnline
        ? onlineRoom?.myPlayerId ?? ''
        : getCurrentPlayer(gameState).id;
      if (!isPlayersTurnToManage(actor, gameState)) {
        showToast('Wait for your turn to mortgage.');
        return;
      }
      playCashIn();
      if (isOnline) dispatchOnlineAction({ type: 'mortgage', spaceIndex });
      else {
        setGameState((prev) => mortgageProperty(prev, actor, spaceIndex));
      }
    },
    [dispatchOnlineAction, gameState, isOnline, onlineRoom?.myPlayerId, showToast]
  );

  const handleUnmortgage = useCallback(
    (spaceIndex: number) => {
      const actor = isOnline
        ? onlineRoom?.myPlayerId ?? ''
        : getCurrentPlayer(gameState).id;
      if (!isPlayersTurnToManage(actor, gameState)) {
        showToast('Wait for your turn to redeem.');
        return;
      }
      playCashOut();
      if (isOnline) dispatchOnlineAction({ type: 'unmortgage', spaceIndex });
      else {
        setGameState((prev) => unmortgageProperty(prev, actor, spaceIndex));
      }
    },
    [dispatchOnlineAction, gameState, isOnline, onlineRoom?.myPlayerId, showToast]
  );

  const handleSettleDebt = useCallback(() => {
    playCashOut();
    if (isOnline) dispatchOnlineAction({ type: 'settleDebt' });
    else setGameState((prev) => settleDebt(prev));
  }, [dispatchOnlineAction, isOnline]);

  const handleBankrupt = useCallback(() => {
    playJailClang();
    if (isOnline) dispatchOnlineAction({ type: 'bankrupt' });
    else if (gameState.pendingDecision?.type === 'debt') {
      const { playerId, creditorId } = gameState.pendingDecision;
      setGameState((prev) => declareBankruptcy(prev, playerId, creditorId));
    }
  }, [dispatchOnlineAction, gameState.pendingDecision, isOnline]);

  const handleProposeTrade = useCallback(
    (offer: TradeOffer) => {
      if (!isPlayersTurnToManage(offer.fromPlayerId, gameState)) {
        showToast('Wait for your turn to trade.');
        return;
      }
      if (isOnline) dispatchOnlineAction({ type: 'proposeTrade', offer });
      else setGameState((prev) => proposeTrade(prev, offer));
    },
    [dispatchOnlineAction, gameState, isOnline, showToast]
  );

  const handleAcceptTrade = useCallback(() => {
    playPropertyBuy();
    if (isOnline) dispatchOnlineAction({ type: 'acceptTrade' });
    else setGameState((prev) => acceptTrade(prev));
  }, [dispatchOnlineAction, isOnline]);

  const handleRejectTrade = useCallback(() => {
    if (isOnline) dispatchOnlineAction({ type: 'rejectTrade' });
    else setGameState((prev) => rejectTrade(prev));
  }, [dispatchOnlineAction, isOnline]);

  // Automatic AI turns (local only)
  useEffect(() => {
    if (isOnline || screen !== 'playing' || isAnimating) return;
    const action = decideAIAction(gameState);
    if (!action) return;

    const delay =
      action.type === 'roll'
        ? 650
        : action.type === 'resolveCard'
        ? 1100
        : 550;

    const t = window.setTimeout(() => {
      switch (action.type) {
        case 'roll':
          handleRoll();
          break;
        case 'payBail':
          handlePayBail();
          break;
        case 'useJailCard':
          handleUseJailCard();
          break;
        case 'buy':
          handleBuy();
          break;
        case 'auction':
          handleStartAuction();
          break;
        case 'bid':
          if (gameState.pendingDecision?.type === 'auction') {
            const bidderId =
              gameState.pendingDecision.activePlayerIds[
                gameState.pendingDecision.currentBidderIndex
              ];
            handleAuctionBid(bidderId, action.amount);
          }
          break;
        case 'passAuction':
          if (gameState.pendingDecision?.type === 'auction') {
            const bidderId =
              gameState.pendingDecision.activePlayerIds[
                gameState.pendingDecision.currentBidderIndex
              ];
            handleAuctionPass(bidderId);
          }
          break;
        case 'resolveCard':
          handleResolveCard();
          break;
        case 'settleDebt':
          handleSettleDebt();
          break;
        case 'sellHouse':
          if (gameState.pendingDecision?.type === 'debt') {
            const pid = gameState.pendingDecision.playerId;
            setGameState((prev) => sellHouse(prev, pid, action.spaceIndex));
          }
          break;
        case 'mortgage':
          if (gameState.pendingDecision?.type === 'debt') {
            const pid = gameState.pendingDecision.playerId;
            setGameState((prev) => mortgageProperty(prev, pid, action.spaceIndex));
          }
          break;
        case 'bankrupt':
          handleBankrupt();
          break;
        case 'buildHouse':
          handleBuild(action.spaceIndex);
          break;
        case 'acceptTrade':
          handleAcceptTrade();
          break;
        case 'rejectTrade':
          handleRejectTrade();
          break;
        case 'endTurn':
          handleEndTurn();
          break;
      }
    }, delay);

    timersRef.current.push(t);
    return () => window.clearTimeout(t);
  }, [
    gameState,
    handleAcceptTrade,
    handleAuctionBid,
    handleAuctionPass,
    handleBankrupt,
    handleBuild,
    handleBuy,
    handleEndTurn,
    handlePayBail,
    handleRejectTrade,
    handleResolveCard,
    handleRoll,
    handleSettleDebt,
    handleStartAuction,
    handleUseJailCard,
    isAnimating,
    isOnline,
    screen,
  ]);

  // 30-second turn timer (server-authoritative online, local countdown offline)
  useEffect(() => {
    if (screen !== 'playing' || gameState.phase === 'gameover') {
      return;
    }

    if (isOnline) {
      if (!serverTurnDeadlineAt) {
        setTurnSecondsLeft(TURN_TIME_LIMIT_SECONDS);
        return;
      }
      const update = () => {
        const rem = Math.max(0, (serverTurnDeadlineAt - Date.now()) / 1000);
        setTurnSecondsLeft(rem);
      };
      update();
      const iv = window.setInterval(update, 150);
      return () => window.clearInterval(iv);
    }

    const pd = gameState.pendingDecision;
    const actorKey =
      pd?.type === 'auction'
        ? `auc:${pd.activePlayerIds[pd.currentBidderIndex]}`
        : pd?.type === 'trade'
        ? `trade:${pd.offer.toPlayerId}`
        : pd?.type === 'debt'
        ? `debt:${pd.playerId}`
        : `turn:${gameState.turnNumber}:${gameState.currentPlayerIndex}:${gameState.rolledDoubles ? 'd' : 'n'}`;

    if (actorKey !== lastActorKeyRef.current) {
      lastActorKeyRef.current = actorKey;
      localDeadlineRef.current = Date.now() + TURN_TIME_LIMIT_SECONDS * 1000;
      setTurnSecondsLeft(TURN_TIME_LIMIT_SECONDS);
    }

    if (isAnimating) {
      // Hold countdown gently during dice roll & token hop animation
      const pausedRemaining = Math.max(turnSecondsLeft, 0.5);
      const iv = window.setInterval(() => {
        localDeadlineRef.current = Date.now() + pausedRemaining * 1000;
      }, 150);
      return () => window.clearInterval(iv);
    }

    if (localDeadlineRef.current === null) {
      localDeadlineRef.current = Date.now() + TURN_TIME_LIMIT_SECONDS * 1000;
    }

    const iv = window.setInterval(() => {
      const deadline = localDeadlineRef.current;
      if (deadline === null) return;
      const rem = (deadline - Date.now()) / 1000;
      if (rem <= 0) {
        window.clearInterval(iv);
        setTurnSecondsLeft(0);
        const curName = getCurrentPlayer(gameStateRef.current).name;
        showToast(`${curName} ran out of time (${TURN_TIME_LIMIT_SECONDS}s)!`);
        setManageTab(null);
        setTradeOpen(false);
        setGameState((prev) => resolveTurnTimeout(prev));
      } else {
        setTurnSecondsLeft(rem);
      }
    }, 150);

    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    gameState.currentPlayerIndex,
    gameState.pendingDecision,
    gameState.phase,
    gameState.rolledDoubles,
    gameState.turnNumber,
    isAnimating,
    isOnline,
    screen,
    serverTurnDeadlineAt,
    showToast,
  ]);

  // Auto-close Manage/Trade modals if it stops being this player's turn
  useEffect(() => {
    if (screen !== 'playing') return;
    const viewerId = isOnline
      ? onlineRoom?.myPlayerId ?? ''
      : getCurrentPlayer(gameState).id;
    const activeTurn = isOnline
      ? onlineRoom?.myPlayerId === getCurrentPlayer(gameState).id
      : !getCurrentPlayer(gameState).isAI;
    const canManageNow =
      activeTurn && isPlayersTurnToManage(viewerId, gameState);

    if (!canManageNow) {
      if (manageTab !== null) setManageTab(null);
      if (tradeOpen) setTradeOpen(false);
    } else if (tradeOpen && gameState.pendingDecision) {
      setTradeOpen(false);
    }
  }, [gameState, isOnline, manageTab, onlineRoom?.myPlayerId, screen, tradeOpen]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const key = e.key.toLowerCase();
      if (key === 'm') {
        e.preventDefault();
        handleToggleMute();
      } else if (key === 'escape' || key === 'p') {
        if (inspectedSpace !== null) setInspectedSpace(null);
        else if (manageTab !== null) setManageTab(null);
        else if (tradeOpen) setTradeOpen(false);
        else if (logOpen) setLogOpen(false);
        else if (screen === 'playing') setScreen('paused');
        else if (screen === 'paused') setScreen('playing');
      } else if (screen === 'playing' && key === 'r') {
        handleRoll();
      } else if (screen === 'playing' && key === 'e') {
        handleEndTurn();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleEndTurn,
    handleRoll,
    handleToggleMute,
    inspectedSpace,
    logOpen,
    manageTab,
    screen,
    tradeOpen,
  ]);

  if (screen === 'title') {
    return (
      <TitleScreen
        hasSavedGame={hasSavedGame}
        bestNetWorth={bestNetWorth}
        initialRoomCode={initialRoomCode}
        onlineRoom={onlineRoom}
        micOn={micOn}
        micError={micError}
        onStartLocal={handleStartLocalGame}
        onResume={handleResumeSaved}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onLeaveRoom={handleLeaveRoom}
        onStartOnlineGame={handleStartOnlineGame}
        onToggleMic={handleToggleMic}
      />
    );
  }

  const current = getCurrentPlayer(gameState);
  const canActAsCurrent = isOnline
    ? onlineRoom?.myPlayerId === current.id
    : !current.isAI;

  const pd = gameState.pendingDecision;
  const canAnswerDecision = (ownerId: string) =>
    isOnline ? onlineRoom?.myPlayerId === ownerId : !gameState.players.find((p) => p.id === ownerId)?.isAI;

  const showBuyModal = screen === 'playing' && pd?.type === 'buy' && canAnswerDecision(pd.playerId);
  const showCardModal = screen === 'playing' && pd?.type === 'card';
  const showAuctionModal = screen === 'playing' && pd?.type === 'auction';
  const showDebtModal = screen === 'playing' && pd?.type === 'debt' && canAnswerDecision(pd.playerId);
  const showTradeIncoming =
    screen === 'playing' && pd?.type === 'trade' && canAnswerDecision(pd.offer.toPlayerId);

  return (
    <div className="phone-backdrop min-h-[100dvh] w-full flex items-center justify-center sm:py-3 sm:px-3 overflow-x-hidden">
      {/* Subtle toast feedback */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-[#052942] border border-sky-300/60 text-white text-xs font-bold shadow-xl"
        >
          {toastMsg}
        </div>
      )}

      {/* Portrait Phone-Screen Sized Game Canvas */}
      <div className="phone-shell ocean-table-bg flex flex-col gap-1.5 sm:gap-2 overflow-hidden">
        <Board
          state={gameState}
          displayPositions={displayPositions}
          hoppingPlayerId={hoppingPlayerId}
          onSelectSpace={(idx) => setInspectedSpace(idx)}
        />

        <GameControlsDeck
          state={gameState}
          displayDice={displayDice}
          rollTrigger={rollTrigger}
          isAnimating={isAnimating}
          diceRolling={diceRolling}
          canActAsCurrent={canActAsCurrent}
          isOnline={isOnline}
          roomCode={onlineRoom?.code ?? null}
          members={onlineRoom?.members ?? []}
          turnSecondsLeft={turnSecondsLeft}
          turnDurationSeconds={TURN_TIME_LIMIT_SECONDS}
          micOn={micOn}
          localSpeaking={localSpeaking}
          muted={muted}
          onToggleMute={handleToggleMute}
          onToggleMic={handleToggleMic}
          onMenu={() => setScreen('paused')}
          onOpenManage={(tab) => {
            const cur = getCurrentPlayer(gameState);
            if (!canActAsCurrent || !isPlayersTurnToManage(cur.id, gameState)) {
              showToast('Wait for your turn.');
              return;
            }
            setManageTab(tab);
          }}
          onOpenTrade={() => {
            const cur = getCurrentPlayer(gameState);
            if (!canActAsCurrent || !isPlayersTurnToManage(cur.id, gameState) || gameState.pendingDecision) {
              showToast('Wait for your turn to trade.');
              return;
            }
            setTradeOpen(true);
          }}
          onOpenLog={() => setLogOpen(true)}
          onRoll={handleRoll}
          onRollComplete={handleRollComplete}
          onEndTurn={handleEndTurn}
          onPayBail={handlePayBail}
          onUseJailCard={handleUseJailCard}
        />
      </div>

      {/* Focused Modals */}
      {showBuyModal && pd.type === 'buy' && (
        <BuyPropertyModal
          state={gameState}
          spaceIndex={pd.spaceIndex}
          onBuy={handleBuy}
          onAuction={handleStartAuction}
          onDecline={handleDeclineBuy}
        />
      )}

      {showAuctionModal && (
        <AuctionModal
          state={gameState}
          localPlayerId={isOnline ? onlineRoom?.myPlayerId : undefined}
          onBid={handleAuctionBid}
          onPass={handleAuctionPass}
        />
      )}

      {showCardModal && pd.type === 'card' && (
        <CardModal
          state={gameState}
          canContinue={canAnswerDecision(pd.playerId)}
          onContinue={handleResolveCard}
        />
      )}

      {showDebtModal && (
        <DebtModal
          state={gameState}
          onSettle={handleSettleDebt}
          onOpenManage={() => setManageTab('mortgage')}
          onBankrupt={handleBankrupt}
        />
      )}

      {showTradeIncoming && (
        <IncomingTradeModal
          state={gameState}
          localPlayerId={isOnline ? onlineRoom?.myPlayerId : undefined}
          onAccept={handleAcceptTrade}
          onReject={handleRejectTrade}
        />
      )}

      {inspectedSpace !== null && !showBuyModal && !showCardModal && (
        <PropertyInspectorModal
          state={gameState}
          spaceIndex={inspectedSpace}
          localPlayerId={isOnline ? onlineRoom?.myPlayerId : undefined}
          onClose={() => setInspectedSpace(null)}
          onBuild={handleBuild}
          onSell={handleSell}
          onMortgage={handleMortgage}
          onUnmortgage={handleUnmortgage}
        />
      )}

      {manageTab !== null && (
        <ManagePropertiesModal
          key={manageTab}
          state={gameState}
          initialTab={manageTab}
          localPlayerId={isOnline ? onlineRoom?.myPlayerId : undefined}
          turnSecondsLeft={turnSecondsLeft}
          onClose={() => setManageTab(null)}
          onBuild={handleBuild}
          onSell={handleSell}
          onMortgage={handleMortgage}
          onUnmortgage={handleUnmortgage}
        />
      )}

      {tradeOpen && (
        <TradeModal
          state={gameState}
          localPlayerId={isOnline ? onlineRoom?.myPlayerId : undefined}
          turnSecondsLeft={turnSecondsLeft}
          onClose={() => setTradeOpen(false)}
          onPropose={handleProposeTrade}
        />
      )}

      {logOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setLogOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Activity Log"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] max-h-[75vh] flex flex-col rounded-xl bg-white text-slate-900 border-2 border-[#083B5E] shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 bg-[#083B5E] text-white flex items-center justify-between">
              <h2 className="font-extrabold text-sm uppercase tracking-wider">
                Game Log
              </h2>
              <button
                type="button"
                onClick={() => setLogOpen(false)}
                aria-label="Close log"
                className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2 text-xs">
              {gameState.log.map((entry) => (
                <div
                  key={entry.id}
                  className="py-1.5 border-b border-slate-200 last:border-b-0 flex gap-2"
                >
                  <span className="font-bold text-slate-400 tabular-nums shrink-0">
                    {entry.turn}.
                  </span>
                  <span
                    className={
                      entry.tone === 'money-in'
                        ? 'text-emerald-700 font-medium'
                        : entry.tone === 'money-out'
                        ? 'text-red-700 font-medium'
                        : entry.tone === 'alert'
                        ? 'text-rose-700 font-bold'
                        : entry.tone === 'property'
                        ? 'text-blue-700 font-semibold'
                        : 'text-slate-800'
                    }
                  >
                    {entry.text}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {screen === 'paused' && (
        <PauseModal
          onResume={() => setScreen('playing')}
          onRestart={() => {
            if (isOnline) {
              dispatchOnlineAction({ type: 'restart' });
              setScreen('playing');
            } else {
              handleStartLocalGame(lastConfig);
            }
          }}
          onTitle={() => {
            if (isOnline) handleLeaveRoom();
            else setScreen('title');
          }}
        />
      )}

      {screen === 'gameover' && endSnapshot && (
        <VictoryModal
          snapshot={endSnapshot}
          bestNetWorth={bestNetWorth}
          onPlayAgain={() => {
            if (isOnline) {
              dispatchOnlineAction({ type: 'restart' });
              setScreen('playing');
            } else {
              handleStartLocalGame(lastConfig);
            }
          }}
          onTitle={() => {
            if (isOnline) handleLeaveRoom();
            else setScreen('title');
          }}
        />
      )}
    </div>
  );
}
