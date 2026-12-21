import { Pause, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import {
  BOARD_SPACES,
  COLOR_GROUP_META,
  formatKSh,
  JAIL_BAIL,
} from '../game/boardData';
import {
  calculateNetWorth,
  getCurrentPlayer,
  getPlayerProperties,
} from '../game/rules';
import { GameState } from '../game/types';
import { TokenIcon } from './Icons';

interface SidebarHUDProps {
  state: GameState;
  isAnimating: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onRoll: () => void;
  onEndTurn: () => void;
  onPayBail: () => void;
  onUseJailCard: () => void;
  onOpenManage: () => void;
  onOpenTrade: () => void;
  onSelectSpace: (spaceIndex: number) => void;
}

export function SidebarHUD({
  state,
  isAnimating,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onRoll,
  onEndTurn,
  onPayBail,
  onUseJailCard,
  onOpenManage,
  onOpenTrade,
  onSelectSpace,
}: SidebarHUDProps) {
  const current = getCurrentPlayer(state);
  const currentSpace = BOARD_SPACES[current.position];
  const isHumanTurn = !current.isAI;
  const canRoll =
    isHumanTurn &&
    state.phase === 'roll' &&
    !state.pendingDecision &&
    !isAnimating;
  const canEnd =
    isHumanTurn &&
    state.phase === 'endTurn' &&
    !state.pendingDecision &&
    !isAnimating;

  const canPayBail =
    isHumanTurn &&
    state.phase === 'roll' &&
    current.inJail &&
    current.cash >= JAIL_BAIL &&
    !state.pendingDecision &&
    !isAnimating;
  const canUseJailCard =
    isHumanTurn &&
    state.phase === 'roll' &&
    current.inJail &&
    current.jailFreeCards > 0 &&
    !state.pendingDecision &&
    !isAnimating;

  const hasOtherAlivePlayers =
    state.players.filter((p) => !p.bankrupt).length >= 2;

  return (
    <aside className="w-full lg:w-[356px] xl:w-[380px] shrink-0 flex flex-col gap-3 rounded-[12px] bg-[#0C241B]/95 border border-[#C4923B]/55 p-4 text-[#F6F1E7] shadow-[0_28px_60px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(244,212,148,0.22)] lg:h-[min(calc(100vh-28px),860px)] lg:overflow-hidden">
      {/* Top utility row */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#C4923B]/20">
        <div>
          <h1
            className="text-lg font-bold tracking-tight text-[#F6F1E7] leading-none"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Keane Monopoly Business
          </h1>
          <div className="text-xs text-[#D8CBB3]/75 mt-1 tabular-nums">
            Turn {state.turnNumber} · {state.lastDice[0]} + {state.lastDice[1]}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            title={muted ? 'Unmute (M)' : 'Mute (M)'}
            className="w-9 h-9 rounded-md flex items-center justify-center bg-[#15382A] hover:bg-[#1D4A38] border border-[#C4923B]/25 text-[#F6F1E7] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game"
            title="Pause (P)"
            className="w-9 h-9 rounded-md flex items-center justify-center bg-[#15382A] hover:bg-[#1D4A38] border border-[#C4923B]/25 text-[#F6F1E7] transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            aria-label="Restart game"
            title="Restart"
            className="w-9 h-9 rounded-md flex items-center justify-center bg-[#15382A] hover:bg-[#1D4A38] border border-[#C4923B]/25 text-[#F6F1E7] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active turn readout & primary action */}
      <div className="space-y-3 pb-3 border-b border-[#C4923B]/20">
        <div className="flex items-center gap-3">
          <span
            className="w-10 h-10 rounded-full flex items-center justify-center border-2 border-[#FDE8B0] shrink-0 shadow"
            style={{ backgroundColor: current.color }}
          >
            <TokenIcon token={current.token} color="#F6F1E7" className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="font-semibold text-[15px] text-[#F6F1E7] truncate">
                {current.name}
              </span>
              <span className="text-xs text-[#D8CBB3]/70 shrink-0">
                {current.isAI ? 'AI' : 'Your turn'}
              </span>
            </div>
            <div className="text-xs text-[#E5BF73] truncate mt-0.5">
              {current.inJail
                ? `Kamiti Jail · Attempt ${current.jailTurns}/3`
                : currentSpace.name}
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[11px] text-[#D8CBB3]/70">Cash</div>
            <div
              data-testid="active-player-cash"
              className="text-sm font-semibold tabular-nums text-[#F6F1E7]"
            >
              {formatKSh(current.cash)}
            </div>
          </div>
        </div>

        {/* Primary Action Button */}
        <div className="flex flex-col gap-2">
          {state.phase === 'roll' && (
            <button
              type="button"
              onClick={onRoll}
              disabled={!canRoll}
              className={`w-full py-2.5 px-4 rounded-md text-sm font-semibold tracking-wide transition-colors whitespace-nowrap ${
                canRoll
                  ? 'bg-[#C4923B] hover:bg-[#D5A34C] text-[#0D231A] cursor-pointer shadow'
                  : 'bg-[#1A3B2D] text-[#D8CBB3]/50 cursor-not-allowed'
              }`}
            >
              {current.isAI
                ? `${current.name} is thinking…`
                : isAnimating
                ? 'Moving…'
                : state.rolledDoubles && !current.inJail
                ? 'Roll Doubles Again'
                : 'Roll Dice'}
            </button>
          )}

          {state.phase === 'endTurn' && (
            <button
              type="button"
              onClick={onEndTurn}
              disabled={!canEnd}
              className={`w-full py-2.5 px-4 rounded-md text-sm font-semibold tracking-wide transition-colors whitespace-nowrap ${
                canEnd
                  ? 'bg-[#F6F1E7] hover:bg-white text-[#0D231A] cursor-pointer shadow'
                  : 'bg-[#1A3B2D] text-[#D8CBB3]/50 cursor-not-allowed'
              }`}
            >
              {current.isAI ? `${current.name} ending turn…` : 'End Turn'}
            </button>
          )}

          {state.phase === 'action' && (
            <div className="py-2.5 px-3 rounded-md bg-[#15382A] text-center text-xs text-[#E5BF73]">
              Complete the active decision to continue
            </div>
          )}

          {/* Jail actions when applicable */}
          {current.inJail && isHumanTurn && state.phase === 'roll' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onPayBail}
                disabled={!canPayBail}
                className="py-2 px-2 rounded-md text-xs font-medium bg-[#173D2E] hover:bg-[#1F503C] border border-[#C4923B]/35 text-[#F6F1E7] disabled:opacity-40 cursor-pointer tabular-nums"
              >
                Pay {formatKSh(JAIL_BAIL)}
              </button>
              <button
                type="button"
                onClick={onUseJailCard}
                disabled={!canUseJailCard}
                className="py-2 px-2 rounded-md text-xs font-medium bg-[#173D2E] hover:bg-[#1F503C] border border-[#C4923B]/35 text-[#F6F1E7] disabled:opacity-40 cursor-pointer"
              >
                Use Free Card ({current.jailFreeCards})
              </button>
            </div>
          )}

          {/* Secondary Utility Controls */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenManage}
              className="py-2 px-3 rounded-md text-xs font-medium bg-[#133326] hover:bg-[#1A4333] border border-[#C4923B]/25 text-[#F6F1E7] transition-colors cursor-pointer whitespace-nowrap"
            >
              Manage Properties
            </button>
            <button
              type="button"
              onClick={onOpenTrade}
              disabled={!isHumanTurn || !hasOtherAlivePlayers || Boolean(state.pendingDecision)}
              className="py-2 px-3 rounded-md text-xs font-medium bg-[#133326] hover:bg-[#1A4333] border border-[#C4923B]/25 text-[#F6F1E7] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              Propose Trade
            </button>
          </div>
        </div>
      </div>

      {/* Player Ledger */}
      <div className="space-y-1.5 pb-3 border-b border-[#C4923B]/20">
        <div className="flex items-center justify-between text-xs text-[#D8CBB3]/70">
          <span>Players</span>
          <span>Cash / Net Worth</span>
        </div>
        <div className="space-y-1.5">
          {state.players.map((p, idx) => {
            const isCurrent = idx === state.currentPlayerIndex;
            const owned = getPlayerProperties(p.id, state);
            const nw = p.bankrupt ? 0 : calculateNetWorth(p.id, state);
            return (
              <div
                key={p.id}
                className={`px-2.5 py-2 rounded-md border transition-colors ${
                  p.bankrupt
                    ? 'bg-[#0B1E17] border-transparent opacity-45'
                    : isCurrent
                    ? 'bg-[#173D2E] border-[#C4923B]/60'
                    : 'bg-[#113024] border-transparent'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 border border-[#F6F1E7]/40"
                    style={{ backgroundColor: p.color }}
                  >
                    <TokenIcon token={p.token} color="#F6F1E7" className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#F6F1E7] truncate">
                      {p.name}
                      {p.isAI ? ' · AI' : ''}
                      {p.bankrupt ? ' · Bankrupt' : ''}
                      {!p.bankrupt && p.inJail ? ' · Jail' : ''}
                    </div>
                    <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                      {owned.length === 0 ? (
                        <span className="text-[11px] text-[#D8CBB3]/55">
                          No deeds
                        </span>
                      ) : (
                        owned.slice(0, 12).map((sp) => (
                          <button
                            key={sp.index}
                            type="button"
                            onClick={() => onSelectSpace(sp.index)}
                            title={sp.name}
                            aria-label={`Inspect ${sp.name}`}
                            className="w-2.5 h-2.5 rounded-[2px] border border-[#F6F1E7]/40 cursor-pointer hover:scale-125 transition-transform"
                            style={{
                              backgroundColor: sp.colorGroup
                                ? COLOR_GROUP_META[sp.colorGroup].hex
                                : sp.type === 'transit'
                                ? '#14231B'
                                : '#C4923B',
                              opacity: state.properties[sp.index].mortgaged ? 0.35 : 1,
                            }}
                          />
                        ))
                      )}
                      {owned.length > 12 && (
                        <span className="text-[10px] text-[#D8CBB3]/70 tabular-nums">
                          +{owned.length - 12}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-xs font-semibold text-[#F6F1E7]">
                      {p.bankrupt ? '—' : formatKSh(p.cash)}
                    </div>
                    {!p.bankrupt && (
                      <div className="text-[11px] text-[#D8CBB3]/70">
                        NW {formatKSh(nw)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Activity Feed */}
      <div className="flex flex-col flex-1 min-h-[120px] overflow-hidden">
        <div className="text-xs text-[#D8CBB3]/70 mb-1.5">Activity</div>
        <div className="flex-1 overflow-y-auto board-scroll pr-1 space-y-1.5">
          {state.log.map((entry) => (
            <div
              key={entry.id}
              className={`text-xs leading-snug py-1 border-b border-[#C4923B]/10 last:border-b-0 ${
                entry.tone === 'money-in'
                  ? 'text-[#A8E0BE]'
                  : entry.tone === 'money-out'
                  ? 'text-[#F0C1B6]'
                  : entry.tone === 'alert'
                  ? 'text-[#F5B09E] font-medium'
                  : entry.tone === 'property'
                  ? 'text-[#F1D596]'
                  : 'text-[#E3DAC8]/85'
              }`}
            >
              <span className="text-[#D8CBB3]/45 mr-1.5 tabular-nums">
                {entry.turn}.
              </span>
              {entry.text}
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
