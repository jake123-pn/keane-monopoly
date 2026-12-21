import { ClipboardList, Clock, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { formatKSh, JAIL_BAIL, TURN_TIME_LIMIT_SECONDS } from '../game/boardData';
import { getCurrentPlayer, isPlayersTurnToManage } from '../game/rules';
import { RoomMember } from '../game/multiplayerTypes';
import { GameState } from '../game/types';
import { BanknoteIcon, PawnPin, TokenIcon } from './Icons';
import { PhysicsDiceTray } from './PhysicsDiceTray';

export type ManageTab = 'all' | 'build' | 'sell' | 'mortgage' | 'redeem';

interface GameControlsDeckProps {
  state: GameState;
  displayDice: [number, number];
  rollTrigger: number;
  isAnimating: boolean;
  diceRolling: boolean;
  canActAsCurrent: boolean;
  isOnline: boolean;
  roomCode: string | null;
  members: RoomMember[];
  turnSecondsLeft: number;
  turnDurationSeconds?: number;
  micOn: boolean;
  localSpeaking: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onToggleMic: () => void;
  onMenu: () => void;
  onOpenManage: (tab: ManageTab) => void;
  onOpenTrade: () => void;
  onOpenLog: () => void;
  onRoll: () => void;
  onRollComplete: () => void;
  onEndTurn: () => void;
  onPayBail: () => void;
  onUseJailCard: () => void;
}

export function GameControlsDeck({
  state,
  displayDice,
  rollTrigger,
  isAnimating,
  diceRolling,
  canActAsCurrent,
  isOnline,
  roomCode,
  members,
  turnSecondsLeft,
  turnDurationSeconds = TURN_TIME_LIMIT_SECONDS,
  micOn,
  localSpeaking,
  muted,
  onToggleMute,
  onToggleMic,
  onMenu,
  onOpenManage,
  onOpenTrade,
  onOpenLog,
  onRoll,
  onRollComplete,
  onEndTurn,
  onPayBail,
  onUseJailCard,
}: GameControlsDeckProps) {
  const current = getCurrentPlayer(state);
  const canRoll =
    canActAsCurrent &&
    state.phase === 'roll' &&
    !state.pendingDecision &&
    !isAnimating;
  const canEnd =
    canActAsCurrent &&
    state.phase === 'endTurn' &&
    !state.pendingDecision &&
    !isAnimating;

  const canPayBail =
    canActAsCurrent &&
    state.phase === 'roll' &&
    current.inJail &&
    current.cash >= JAIL_BAIL &&
    !state.pendingDecision &&
    !isAnimating;
  const canUseJailCard =
    canActAsCurrent &&
    state.phase === 'roll' &&
    current.inJail &&
    current.jailFreeCards > 0 &&
    !state.pendingDecision &&
    !isAnimating;

  const memberByPlayerId = new Map<string, RoomMember>();
  for (const m of members) memberByPlayerId.set(m.playerId, m);

  const hasOtherAlivePlayers =
    state.players.filter((p) => !p.bankrupt).length >= 2;
  const canManageTurn =
    canActAsCurrent &&
    !isAnimating &&
    isPlayersTurnToManage(current.id, state);
  const canOpenTrade =
    canManageTurn && hasOtherAlivePlayers && !state.pendingDecision;
  const offTurnTitle = canManageTurn ? undefined : 'Wait for your turn';
  const clampedSeconds = Math.max(0, Math.min(turnDurationSeconds, Math.ceil(turnSecondsLeft)));
  const timerPct = Math.max(0, Math.min(100, (turnSecondsLeft / turnDurationSeconds) * 100));
  const timerUrgent = clampedSeconds <= 5;
  const timerWarn = clampedSeconds <= 10 && clampedSeconds > 5;

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col gap-1.5 sm:gap-2">
      {/* Compact Phone 2x3 Glossy Action Toolbar */}
      <div className="grid grid-cols-3 gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onMenu}
          className="btn-gloss-blue btn-gloss-active py-2 px-2 rounded-md text-white font-black text-xs tracking-wide uppercase cursor-pointer whitespace-nowrap"
        >
          Menu
        </button>
        <button
          type="button"
          onClick={() => onOpenManage('build')}
          disabled={!canManageTurn}
          title={offTurnTitle}
          className="btn-gloss-green btn-gloss-active py-2 px-2 rounded-md text-white font-black text-xs tracking-wide uppercase cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
        >
          Build
        </button>
        <button
          type="button"
          onClick={() => onOpenManage('sell')}
          disabled={!canManageTurn}
          title={offTurnTitle}
          className="btn-gloss-green btn-gloss-active py-2 px-2 rounded-md text-white font-black text-xs tracking-wide uppercase cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
        >
          Sell
        </button>
        <button
          type="button"
          onClick={() => onOpenManage('mortgage')}
          disabled={!canManageTurn}
          title={offTurnTitle}
          className="btn-gloss-green btn-gloss-active py-2 px-2 rounded-md text-white font-black text-xs tracking-wide uppercase cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
        >
          Mortgage
        </button>
        <button
          type="button"
          onClick={() => onOpenManage('redeem')}
          disabled={!canManageTurn}
          title={offTurnTitle}
          className="btn-gloss-green btn-gloss-active py-2 px-2 rounded-md text-white font-black text-xs tracking-wide uppercase cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
        >
          Redeem
        </button>
        <button
          type="button"
          onClick={onOpenTrade}
          disabled={!canOpenTrade}
          title={canOpenTrade ? undefined : !canManageTurn ? 'Wait for your turn' : 'Cannot trade right now'}
          className="btn-gloss-orange btn-gloss-active py-2 px-2 rounded-md text-white font-black text-xs tracking-wide uppercase cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
        >
          Trade
        </button>
      </div>

      {/* Full-width Player Cards */}
      <div className="w-full grid grid-cols-2 gap-1.5 sm:gap-2 shrink-0">
        {state.players.map((p, idx) => {
          const isCurrent = idx === state.currentPlayerIndex;
          const rm = memberByPlayerId.get(p.id);
          const isSpeaking = rm ? rm.speaking : false;
          const isMicOn = rm ? rm.micOn : false;

          return (
            <div
              key={p.id}
              className={`relative min-w-0 overflow-hidden rounded-lg px-2 py-1.5 flex items-center gap-2 transition-all border-2 ${
                p.bankrupt
                  ? 'bg-[#063B5E]/40 border-white/20 opacity-55'
                  : isCurrent
                  ? 'bg-white/95 border-[#FDE047] shadow-[0_6px_14px_rgba(0,0,0,0.28)]'
                  : 'bg-[#063B5E]/65 border-white/40 backdrop-blur-sm shadow-md'
              }`}
            >
              <div
                className={`relative w-9 h-9 rounded-full flex items-center justify-center shrink-0 border-2 ${
                  isSpeaking
                    ? 'border-emerald-400 animate-speak-pulse'
                    : 'border-white shadow'
                }`}
                style={{ backgroundColor: p.color }}
              >
                <TokenIcon token={p.token} color="#FFFFFF" className="w-5 h-5" />
                {isOnline && (
                  <span
                    className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center border border-white ${
                      isMicOn ? 'bg-emerald-500 text-white' : 'bg-slate-600 text-slate-200'
                    }`}
                    title={isMicOn ? 'Mic on' : 'Mic muted'}
                  >
                    {isMicOn ? <Mic className="w-2 h-2" /> : <MicOff className="w-2 h-2" />}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 min-w-0">
                  <PawnPin color={p.color} className="w-3 h-3.5 shrink-0" />
                  <span
                    className="text-[11px] font-extrabold truncate px-1.5 py-0.5 rounded text-white leading-none"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.name}
                  </span>
                </div>
                <div className="flex items-center gap-1 mt-1 min-w-0">
                  <BanknoteIcon className="w-4 h-3 shrink-0" />
                  <span
                    className={`text-xs font-black tabular-nums leading-none whitespace-nowrap ${
                      isCurrent ? 'text-[#15803D]' : 'text-[#FEF08A]'
                    }`}
                  >
                    {p.bankrupt ? 'OUT' : formatKSh(p.cash)}
                  </span>
                </div>
              </div>

              {isCurrent && !p.bankrupt && state.phase !== 'gameover' && (
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-200/80 overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-200 ease-linear ${
                      timerUrgent
                        ? 'bg-red-500'
                        : timerWarn
                        ? 'bg-amber-400'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Centered Utility Controls: Live Mic + Log + SFX + 30s Timer */}
      <div className="flex items-center justify-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleMic}
          aria-label={micOn ? 'Mute microphone' : 'Turn on microphone'}
          title={micOn ? 'Mute mic' : isOnline ? 'Talk with friends' : 'Mic (online room)'}
          className={`px-3 h-9 rounded-lg flex items-center gap-1.5 border-2 text-xs font-extrabold transition-all cursor-pointer shadow ${
            micOn
              ? localSpeaking
                ? 'bg-emerald-500 border-emerald-200 text-white animate-speak-pulse'
                : 'bg-emerald-600 border-emerald-300 text-white'
              : 'bg-[#083B5E] hover:bg-[#0D5180] border-sky-300/60 text-white'
          }`}
        >
          {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          <span>{micOn ? 'Mic On' : 'Mic'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenLog}
          aria-label="Open activity log"
          title="Activity Log"
          className="w-10 h-9 rounded-lg bg-[#083B5E] hover:bg-[#0D5180] border border-sky-300/50 text-white flex items-center justify-center cursor-pointer shadow"
        >
          <ClipboardList className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute game sounds' : 'Mute game sounds'}
          title={muted ? 'Unmute SFX (M)' : 'Mute SFX (M)'}
          className="w-9 h-9 rounded-lg bg-[#083B5E] hover:bg-[#0D5180] border border-sky-300/50 text-white flex items-center justify-center cursor-pointer shadow"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {state.phase !== 'gameover' && (
          <div
            data-testid="turn-timer"
            aria-label={`Turn time remaining: ${clampedSeconds} seconds`}
            className={`h-9 px-2.5 rounded-lg border-2 flex items-center gap-1 text-xs font-black tabular-nums shadow transition-colors ${
              timerUrgent
                ? 'bg-red-600 border-red-200 text-white animate-pulse'
                : timerWarn
                ? 'bg-amber-400 border-amber-100 text-[#08334E]'
                : 'bg-[#083B5E] border-sky-300/60 text-[#FEF08A]'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{clampedSeconds}s</span>
          </div>
        )}

        {isOnline && roomCode && (
          <span className="ml-auto px-2 py-1.5 rounded-lg bg-black/25 text-white/95 text-[10px] font-bold tabular-nums">
            {roomCode}
          </span>
        )}
      </div>

      {/* Real-time 3D Physics Dice Tray */}
      <PhysicsDiceTray
        dice={displayDice}
        rollTrigger={rollTrigger}
        canRoll={canRoll}
        onRoll={onRoll}
        onRollComplete={onRollComplete}
      />

      {/* Thumb-friendly Action Prompt / Jail buttons pinned to bottom thumb zone */}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5 pb-1 shrink-0">
        {state.phase === 'roll' && (
          <button
            type="button"
            onClick={onRoll}
            disabled={!canRoll}
            className={`px-7 py-2 rounded-full text-sm font-extrabold tracking-wide transition-all cursor-pointer ${
              canRoll
                ? 'bg-white text-[#075B8C] hover:bg-[#FDE047] hover:text-[#08334E] shadow-lg'
                : 'bg-white/15 text-white/85 cursor-default'
            }`}
          >
            {diceRolling
              ? 'Rolling…'
              : isAnimating
              ? 'Moving…'
              : canRoll
              ? state.rolledDoubles && !current.inJail
                ? 'Roll doubles again!'
                : 'Roll the dice'
              : `${current.name}’s turn`}
          </button>
        )}

        {state.phase === 'endTurn' && (
          <button
            type="button"
            onClick={onEndTurn}
            disabled={!canEnd}
            className={`px-7 py-2 rounded-full text-sm font-extrabold tracking-wide transition-all cursor-pointer ${
              canEnd
                ? 'bg-[#FDE047] text-[#08334E] hover:bg-white shadow-lg'
                : 'bg-white/15 text-white/85 cursor-default'
            }`}
          >
            {canEnd ? 'End Turn' : `${current.name} ending turn…`}
          </button>
        )}

        {canPayBail && (
          <button
            type="button"
            onClick={onPayBail}
            className="px-4 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-[#08334E] text-xs font-extrabold cursor-pointer tabular-nums"
          >
            Pay Bail {formatKSh(JAIL_BAIL)}
          </button>
        )}

        {canUseJailCard && (
          <button
            type="button"
            onClick={onUseJailCard}
            className="px-4 py-1.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-[#08334E] text-xs font-extrabold cursor-pointer"
          >
            Free Card ({current.jailFreeCards})
          </button>
        )}
      </div>
    </div>
  );
}
