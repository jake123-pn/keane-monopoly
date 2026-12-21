import { useState } from 'react';
import { X } from 'lucide-react';
import {
  BOARD_SPACES,
  COLOR_GROUP_META,
  formatKSh,
} from '../game/boardData';
import {
  canBuildHouse,
  canMortgage,
  canSellHouse,
  canUnmortgage,
  getCurrentPlayer,
  getPlayer,
  getPlayerProperties,
  getUnmortgageCost,
  isPlayersTurnToManage,
} from '../game/rules';
import {
  BoardSpace,
  GameEndSnapshot,
  GameState,
  TradeOffer,
} from '../game/types';
import { ManageTab } from './GameControlsDeck';
import { SpaceGlyph, TokenIcon } from './Icons';

function DeedCardHeader({ space }: { space: BoardSpace }) {
  const colorMeta = space.colorGroup ? COLOR_GROUP_META[space.colorGroup] : null;
  if (colorMeta) {
    return (
      <div
        className="px-5 py-4 text-center"
        style={{ backgroundColor: colorMeta.hex, color: colorMeta.textOnColor }}
      >
        <div className="text-[11px] font-semibold opacity-90 tracking-wide uppercase">
          {space.region || colorMeta.name}
        </div>
        <h2
          className="text-xl font-black mt-0.5 leading-tight"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {space.name}
        </h2>
      </div>
    );
  }
  return (
    <div className="px-5 py-4 text-center bg-[#083B5E] text-white flex flex-col items-center">
      {(space.type === 'transit' ||
        space.type === 'utility' ||
        space.type === 'chance' ||
        space.type === 'harambee' ||
        space.type === 'tax') && (
        <SpaceGlyph type={space.type} className="w-6 h-6 mb-1" />
      )}
      <h2
        className="text-xl font-black leading-tight"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {space.name}
      </h2>
      {space.region && (
        <div className="text-[11px] font-semibold text-[#FDE047] mt-0.5">
          {space.region}
        </div>
      )}
    </div>
  );
}

function RentTable({ space }: { space: BoardSpace }) {
  if (space.type === 'property' && space.rent) {
    const rows = [
      ['Base Rent', space.rent[0]],
      ['With Full Colour Set', space.rent[0] * 2],
      ['With 1 House', space.rent[1]],
      ['With 2 Houses', space.rent[2]],
      ['With 3 Houses', space.rent[3]],
      ['With 4 Houses', space.rent[4]],
      ['With Hotel', space.rent[5]],
    ] as const;
    return (
      <div className="space-y-1 text-xs text-slate-800">
        {rows.map(([label, val]) => (
          <div
            key={label}
            className="flex items-center justify-between py-0.5 border-b border-slate-200 last:border-b-0"
          >
            <span>{label}</span>
            <span className="font-bold tabular-nums">{formatKSh(val)}</span>
          </div>
        ))}
        <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span>House Cost · {formatKSh(space.houseCost ?? 0)}</span>
          <span>Mortgage · {formatKSh(space.mortgageValue ?? 0)}</span>
        </div>
      </div>
    );
  }

  if (space.type === 'transit') {
    return (
      <div className="space-y-1 text-xs text-slate-800">
        {[1, 2, 3, 4].map((count, i) => (
          <div
            key={count}
            className="flex items-center justify-between py-0.5 border-b border-slate-200 last:border-b-0"
          >
            <span>
              {count} Transit Hub{count > 1 ? 's' : ''} Owned
            </span>
            <span className="font-bold tabular-nums">
              {formatKSh([2500, 5000, 10000, 20000][i])}
            </span>
          </div>
        ))}
        <div className="pt-2 text-[11px] text-slate-500 tabular-nums">
          Mortgage Value · {formatKSh(space.mortgageValue ?? 0)}
        </div>
      </div>
    );
  }

  if (space.type === 'utility') {
    return (
      <div className="space-y-2 text-xs text-slate-800">
        <p>
          With 1 utility owned, rent is <strong>400×</strong> dice total.
        </p>
        <p>
          With both KPLC &amp; Nairobi Water owned, rent is{' '}
          <strong>1,000×</strong> dice total.
        </p>
        <div className="pt-1 text-[11px] text-slate-500 tabular-nums">
          Mortgage Value · {formatKSh(space.mortgageValue ?? 0)}
        </div>
      </div>
    );
  }

  return (
    <p className="text-sm text-slate-700 text-center py-2">
      {space.description || 'Special Kenyan landmark space.'}
    </p>
  );
}

/* ---------------- Buy Property Modal ---------------- */
export function BuyPropertyModal({
  state,
  spaceIndex,
  onBuy,
  onAuction,
  onDecline,
}: {
  state: GameState;
  spaceIndex: number;
  onBuy: () => void;
  onAuction: () => void;
  onDecline: () => void;
}) {
  const space = BOARD_SPACES[spaceIndex];
  const player = getCurrentPlayer(state);
  const price = space.price ?? 0;
  const canAfford = player.cash >= price;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Buy ${space.name}`}
        className="bg-white border-2 border-[#083B5E] shadow-2xl w-full max-w-[356px] rounded-xl text-slate-900 animate-modal-enter overflow-hidden"
      >
        <DeedCardHeader space={space} />
        <div className="p-5 space-y-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Purchase Price
            </span>
            <span className="text-xl font-black tabular-nums text-[#15803D]">
              {formatKSh(price)}
            </span>
          </div>
          <RentTable space={space} />
          <div className="text-xs text-slate-600 flex items-center justify-between pt-1">
            <span>{player.name}’s cash</span>
            <span className="font-bold tabular-nums text-slate-900">
              {formatKSh(player.cash)}
            </span>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onBuy}
              disabled={!canAfford}
              className="btn-gloss-green btn-gloss-active w-full py-2.5 px-4 rounded-lg text-white font-black text-sm disabled:opacity-40 cursor-pointer"
            >
              {canAfford ? `Buy for ${formatKSh(price)}` : 'Insufficient Cash'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onAuction}
                className="btn-gloss-orange btn-gloss-active py-2 px-3 rounded-lg text-white font-bold text-xs cursor-pointer"
              >
                Auction
              </button>
              <button
                type="button"
                onClick={onDecline}
                className="py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
              >
                Pass
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Auction Modal ---------------- */
export function AuctionModal({
  state,
  localPlayerId,
  onBid,
  onPass,
}: {
  state: GameState;
  localPlayerId?: string;
  onBid: (playerId: string, amount: number) => void;
  onPass: (playerId: string) => void;
}) {
  if (state.pendingDecision?.type !== 'auction') return null;
  const auc = state.pendingDecision;
  const space = BOARD_SPACES[auc.spaceIndex];
  const bidderId = auc.activePlayerIds[auc.currentBidderIndex];
  const bidder = getPlayer(state, bidderId);
  const highest = auc.highestBidderId
    ? getPlayer(state, auc.highestBidderId)
    : null;
  const minBid = auc.highestBidderId ? auc.currentBid + 500 : auc.currentBid;
  const canBid = localPlayerId ? bidder.id === localPlayerId : !bidder.isAI;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Auction for ${space.name}`}
        className="bg-white border-2 border-[#083B5E] shadow-2xl w-full max-w-[372px] rounded-xl text-slate-900 animate-modal-enter overflow-hidden"
      >
        <DeedCardHeader space={space} />
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wide">
              Current Bid
            </span>
            <span className="text-lg font-black tabular-nums text-[#083B5E]">
              {formatKSh(auc.currentBid)}
            </span>
          </div>
          <div className="text-xs text-slate-600">
            Highest bidder:{' '}
            <strong className="text-slate-900">
              {highest ? highest.name : 'None yet'}
            </strong>
          </div>
          <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="w-8 h-8 rounded-full flex items-center justify-center border border-white shadow"
                style={{ backgroundColor: bidder.color }}
              >
                <TokenIcon token={bidder.token} color="#FFFFFF" className="w-4 h-4" />
              </span>
              <span className="text-sm font-bold text-slate-900">
                {bidder.name}
                {bidder.isAI ? ' (AI)' : ''}
              </span>
            </div>
            <span className="text-xs font-bold tabular-nums text-[#15803D]">
              {formatKSh(bidder.cash)}
            </span>
          </div>

          {canBid ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={bidder.cash < minBid}
                  onClick={() => onBid(bidder.id, minBid)}
                  className="btn-gloss-green btn-gloss-active py-2.5 px-3 rounded-lg text-white font-bold text-xs disabled:opacity-40 cursor-pointer tabular-nums"
                >
                  Bid {formatKSh(minBid)}
                </button>
                <button
                  type="button"
                  disabled={bidder.cash < minBid + 2000}
                  onClick={() => onBid(bidder.id, minBid + 2000)}
                  className="btn-gloss-orange btn-gloss-active py-2.5 px-3 rounded-lg text-white font-bold text-xs disabled:opacity-40 cursor-pointer tabular-nums"
                >
                  Bid {formatKSh(minBid + 2000)}
                </button>
              </div>
              <button
                type="button"
                onClick={() => onPass(bidder.id)}
                className="w-full py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Withdraw from Auction
              </button>
            </div>
          ) : (
            <div className="text-xs font-semibold text-center text-slate-500 py-2">
              Waiting for {bidder.name}’s bid…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Card Modal (Chance / Harambee) ---------------- */
export function CardModal({
  state,
  canContinue = true,
  onContinue,
}: {
  state: GameState;
  canContinue?: boolean;
  onContinue: () => void;
}) {
  if (state.pendingDecision?.type !== 'card') return null;
  const { card, playerId } = state.pendingDecision;
  const player = getPlayer(state, playerId);
  const isChance = card.deck === 'chance';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${isChance ? 'Chance' : 'Harambee'} card`}
        className="bg-white shadow-2xl w-full max-w-[368px] rounded-xl text-slate-900 border-[3px] animate-modal-enter overflow-hidden"
        style={{ borderColor: isChance ? '#DC2626' : '#1D4ED8' }}
      >
        <div
          className="px-5 py-3 text-center text-xs font-black tracking-[0.2em] uppercase text-white"
          style={{ backgroundColor: isChance ? '#DC2626' : '#1D4ED8' }}
        >
          {isChance ? 'Chance' : 'Harambee'}
        </div>
        <div className="p-6 text-center space-y-3">
          <div className="text-xs font-semibold text-slate-500">
            {player.name} drew
          </div>
          <h2
            className="text-2xl font-black text-slate-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {card.title}
          </h2>
          <p className="text-sm text-slate-700 leading-relaxed">{card.text}</p>
          <div className="pt-3">
            {canContinue ? (
              <button
                type="button"
                onClick={onContinue}
                className="w-full py-2.5 px-5 rounded-lg font-black text-sm text-white cursor-pointer shadow-md hover:brightness-110 transition-all"
                style={{ backgroundColor: isChance ? '#DC2626' : '#1D4ED8' }}
              >
                Continue
              </button>
            ) : (
              <div className="text-xs font-semibold text-slate-500 py-2">
                Waiting for {player.name} to continue…
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Debt Liquidation Modal ---------------- */
export function DebtModal({
  state,
  onSettle,
  onOpenManage,
  onBankrupt,
}: {
  state: GameState;
  onSettle: () => void;
  onOpenManage: () => void;
  onBankrupt: () => void;
}) {
  if (state.pendingDecision?.type !== 'debt') return null;
  const { playerId, amount, reason } = state.pendingDecision;
  const player = getPlayer(state, playerId);
  const canSettle = player.cash >= amount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Funds required"
        className="w-full max-w-[364px] rounded-xl bg-white text-slate-900 shadow-2xl border-2 border-red-600 overflow-hidden animate-modal-enter"
      >
        <div className="px-5 py-3 bg-red-600 text-white">
          <div className="text-[11px] font-bold uppercase tracking-wider opacity-90">
            Payment Due
          </div>
          <h2
            className="text-xl font-black mt-0.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {player.name} owes {formatKSh(amount)}
          </h2>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600">{reason}</p>

          <div className="flex items-center justify-between text-xs py-2.5 border-y border-slate-200 tabular-nums">
            <span className="font-semibold text-slate-600">Available cash</span>
            <span
              className={
                canSettle
                  ? 'font-black text-[#15803D]'
                  : 'font-black text-red-600'
              }
            >
              {formatKSh(player.cash)}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!canSettle}
              onClick={onSettle}
              className="btn-gloss-green btn-gloss-active w-full py-2.5 rounded-lg text-white font-black text-sm disabled:opacity-40 cursor-pointer"
            >
              Pay {formatKSh(amount)}
            </button>
            <button
              type="button"
              onClick={onOpenManage}
              className="w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs cursor-pointer"
            >
              Sell Houses or Mortgage Deeds
            </button>
            <button
              type="button"
              onClick={onBankrupt}
              className="w-full py-2 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 font-bold text-xs cursor-pointer"
            >
              Declare Bankruptcy
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Property Inspector Modal ---------------- */
export function PropertyInspectorModal({
  state,
  spaceIndex,
  localPlayerId,
  onClose,
  onBuild,
  onSell,
  onMortgage,
  onUnmortgage,
}: {
  state: GameState;
  spaceIndex: number;
  localPlayerId?: string;
  onClose: () => void;
  onBuild: (spaceIndex: number) => void;
  onSell: (spaceIndex: number) => void;
  onMortgage: (spaceIndex: number) => void;
  onUnmortgage: (spaceIndex: number) => void;
}) {
  const space = BOARD_SPACES[spaceIndex];
  const prop = state.properties[spaceIndex];
  const owner = prop?.ownerId
    ? state.players.find((p) => p.id === prop.ownerId) ?? null
    : null;
  const current = getCurrentPlayer(state);
  const canManage = Boolean(
    owner &&
      isPlayersTurnToManage(owner.id, state) &&
      (localPlayerId ? owner.id === localPlayerId : !owner.isAI && owner.id === current.id)
  );

  const buildCheck = canManage && owner
    ? canBuildHouse(owner.id, spaceIndex, state)
    : { allowed: false };
  const sellCheck = canManage && owner
    ? canSellHouse(owner.id, spaceIndex, state)
    : { allowed: false };
  const mortCheck = canManage && owner
    ? canMortgage(owner.id, spaceIndex, state)
    : { allowed: false };
  const unmortCheck = canManage && owner
    ? canUnmortgage(owner.id, spaceIndex, state)
    : { allowed: false };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={space.name}
        onClick={(e) => e.stopPropagation()}
        className="bg-white border-2 border-[#083B5E] shadow-2xl w-full max-w-[356px] rounded-xl text-slate-900 animate-modal-enter overflow-hidden relative"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close deed"
          className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/25 hover:bg-black/40 text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
        <DeedCardHeader space={space} />
        <div className="p-5 space-y-4">
          {space.price && (
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                {owner ? `Owned by ${owner.name}` : 'Available to buy'}
                {prop?.mortgaged ? ' · Mortgaged' : ''}
              </span>
              <span className="font-black text-sm text-[#15803D] tabular-nums">
                {formatKSh(space.price)}
              </span>
            </div>
          )}

          <RentTable space={space} />

          {canManage && prop && (
            <div className="space-y-2 pt-2 border-t border-slate-200">
              {space.type === 'property' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!buildCheck.allowed}
                    onClick={() => onBuild(spaceIndex)}
                    title={buildCheck.reason}
                    className="btn-gloss-green btn-gloss-active py-2 px-2 rounded-lg text-white text-xs font-bold disabled:opacity-35 cursor-pointer"
                  >
                    {prop.houses === 4 ? 'Build Hotel' : 'Build House'}
                  </button>
                  <button
                    type="button"
                    disabled={!sellCheck.allowed}
                    onClick={() => onSell(spaceIndex)}
                    title={sellCheck.reason}
                    className="py-2 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold disabled:opacity-35 cursor-pointer"
                  >
                    Sell Building
                  </button>
                </div>
              )}
              {prop.mortgaged ? (
                <button
                  type="button"
                  disabled={!unmortCheck.allowed}
                  onClick={() => onUnmortgage(spaceIndex)}
                  className="btn-gloss-orange btn-gloss-active w-full py-2 px-3 rounded-lg text-white text-xs font-bold disabled:opacity-40 cursor-pointer tabular-nums"
                >
                  Redeem ({formatKSh(getUnmortgageCost(space))})
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!mortCheck.allowed}
                  onClick={() => onMortgage(spaceIndex)}
                  className="w-full py-2 px-3 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold disabled:opacity-35 cursor-pointer tabular-nums"
                >
                  Mortgage (+{formatKSh(space.mortgageValue ?? 0)})
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Manage Portfolio Modal ---------------- */
const MANAGE_TABS: { id: ManageTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'build', label: 'Build' },
  { id: 'sell', label: 'Sell' },
  { id: 'mortgage', label: 'Mortgage' },
  { id: 'redeem', label: 'Redeem' },
];

export function ManagePropertiesModal({
  state,
  initialTab = 'all',
  localPlayerId,
  turnSecondsLeft,
  onClose,
  onBuild,
  onSell,
  onMortgage,
  onUnmortgage,
}: {
  state: GameState;
  initialTab?: ManageTab;
  localPlayerId?: string;
  turnSecondsLeft?: number;
  onClose: () => void;
  onBuild: (spaceIndex: number) => void;
  onSell: (spaceIndex: number) => void;
  onMortgage: (spaceIndex: number) => void;
  onUnmortgage: (spaceIndex: number) => void;
}) {
  const [activeTab, setActiveTab] = useState<ManageTab>(initialTab);
  const viewer = localPlayerId
    ? state.players.find((p) => p.id === localPlayerId) ?? getCurrentPlayer(state)
    : getCurrentPlayer(state);
  const owned = getPlayerProperties(viewer.id, state);
  const isMyTurn = isPlayersTurnToManage(viewer.id, state);
  const canEdit = isMyTurn && (localPlayerId ? viewer.id === localPlayerId : !viewer.isAI);

  const filtered = owned.filter((sp) => {
    const prop = state.properties[sp.index];
    if (activeTab === 'all') return true;
    if (activeTab === 'build') return sp.type === 'property' && !prop.mortgaged;
    if (activeTab === 'sell') return sp.type === 'property' && prop.houses > 0;
    if (activeTab === 'mortgage') return !prop.mortgaged;
    if (activeTab === 'redeem') return prop.mortgaged;
    return true;
  });

  const emptyMessage =
    owned.length === 0
      ? 'No properties owned yet. Roll the dice and land on an estate to buy your first deed.'
      : activeTab === 'build'
      ? 'No unmortgaged estates ready for building.'
      : activeTab === 'sell'
      ? 'No houses or hotels built yet to sell.'
      : activeTab === 'mortgage'
      ? 'All owned properties are currently mortgaged.'
      : 'No mortgaged properties to redeem right now.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Manage Properties"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] max-h-[85vh] flex flex-col rounded-xl bg-white text-slate-900 shadow-2xl border-2 border-[#083B5E] animate-modal-enter overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-[#083B5E] text-white flex items-center justify-between">
          <div>
            <h2
              className="text-lg font-black leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {viewer.name}’s Portfolio
            </h2>
            <div className="text-xs font-semibold text-[#FDE047] tabular-nums">
              Cash: {formatKSh(viewer.cash)} · {owned.length} deed
              {owned.length === 1 ? '' : 's'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {typeof turnSecondsLeft === 'number' && (
              <span
                className={`px-2 py-0.5 rounded-md text-xs font-black tabular-nums ${
                  turnSecondsLeft <= 5
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'bg-white/15 text-[#FDE047]'
                }`}
              >
                {Math.max(0, Math.ceil(turnSecondsLeft))}s
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close portfolio"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!canEdit && (
          <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs font-bold text-center">
            Wait for your turn to build, sell, mortgage, or redeem.
          </div>
        )}

        {/* Focused Tabs */}
        <div className="grid grid-cols-5 gap-1 p-2 bg-slate-100 border-b border-slate-200">
          {MANAGE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`py-1.5 px-1 rounded-md text-[11px] sm:text-xs font-extrabold uppercase tracking-wide cursor-pointer transition-all ${
                activeTab === t.id
                  ? 'bg-[#083B5E] text-white shadow'
                  : 'bg-white text-slate-600 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {filtered.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">
              {emptyMessage}
            </p>
          ) : (
            filtered.map((sp) => {
              const prop = state.properties[sp.index];
              const meta = sp.colorGroup ? COLOR_GROUP_META[sp.colorGroup] : null;
              const bCheck = canBuildHouse(viewer.id, sp.index, state);
              const sCheck = canSellHouse(viewer.id, sp.index, state);
              const mCheck = canMortgage(viewer.id, sp.index, state);
              const uCheck = canUnmortgage(viewer.id, sp.index, state);

              return (
                <div
                  key={sp.index}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-3.5 h-10 rounded-sm shrink-0 shadow-inner"
                      style={{
                        backgroundColor: meta
                          ? meta.hex
                          : sp.type === 'transit'
                          ? '#0F172A'
                          : '#083B5E',
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {sp.name}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {prop.mortgaged
                          ? `Mortgaged · Redeem ${formatKSh(getUnmortgageCost(sp))}`
                          : prop.houses === 5
                          ? 'Hotel built'
                          : prop.houses > 0
                          ? `${prop.houses} house${prop.houses > 1 ? 's' : ''}`
                          : formatKSh(sp.price ?? 0)}
                      </div>
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(activeTab === 'all' || activeTab === 'build') &&
                        sp.type === 'property' &&
                        !prop.mortgaged && (
                          <button
                            type="button"
                            disabled={!bCheck.allowed}
                            title={bCheck.reason}
                            onClick={() => onBuild(sp.index)}
                            className="btn-gloss-green btn-gloss-active px-3 py-1.5 rounded-md text-white text-xs font-bold disabled:opacity-35 cursor-pointer"
                          >
                            +{prop.houses === 4 ? 'Hotel' : 'House'}
                          </button>
                        )}
                      {(activeTab === 'all' || activeTab === 'sell') &&
                        sp.type === 'property' &&
                        prop.houses > 0 && (
                          <button
                            type="button"
                            disabled={!sCheck.allowed}
                            title={sCheck.reason}
                            onClick={() => onSell(sp.index)}
                            className="px-3 py-1.5 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold disabled:opacity-35 cursor-pointer"
                          >
                            Sell
                          </button>
                        )}
                      {(activeTab === 'all' || activeTab === 'redeem') &&
                        prop.mortgaged && (
                          <button
                            type="button"
                            disabled={!uCheck.allowed}
                            onClick={() => onUnmortgage(sp.index)}
                            className="btn-gloss-orange btn-gloss-active px-3 py-1.5 rounded-md text-white text-xs font-bold disabled:opacity-35 cursor-pointer tabular-nums"
                          >
                            Redeem {formatKSh(getUnmortgageCost(sp))}
                          </button>
                        )}
                      {(activeTab === 'all' || activeTab === 'mortgage') &&
                        !prop.mortgaged && (
                          <button
                            type="button"
                            disabled={!mCheck.allowed}
                            onClick={() => onMortgage(sp.index)}
                            className="px-3 py-1.5 rounded-md border border-slate-300 hover:bg-slate-200 text-slate-800 text-xs font-bold disabled:opacity-35 cursor-pointer"
                          >
                            Mortgage
                          </button>
                        )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Trade Builder Modal ---------------- */
export function TradeModal({
  state,
  localPlayerId,
  turnSecondsLeft,
  onClose,
  onPropose,
}: {
  state: GameState;
  localPlayerId?: string;
  turnSecondsLeft?: number;
  onClose: () => void;
  onPropose: (offer: TradeOffer) => void;
}) {
  const from = localPlayerId
    ? state.players.find((p) => p.id === localPlayerId) ?? getCurrentPlayer(state)
    : getCurrentPlayer(state);
  const isMyTurn = isPlayersTurnToManage(from.id, state);
  const targets = state.players.filter((p) => !p.bankrupt && p.id !== from.id);
  const [targetId, setTargetId] = useState(targets[0]?.id ?? '');
  const [offerCash, setOfferCash] = useState(0);
  const [requestCash, setRequestCash] = useState(0);
  const [offerProps, setOfferProps] = useState<number[]>([]);
  const [requestProps, setRequestProps] = useState<number[]>([]);

  const target = targets.find((t) => t.id === targetId) ?? targets[0];
  if (!target) return null;

  const myProps = getPlayerProperties(from.id, state);
  const theirProps = getPlayerProperties(target.id, state);

  const toggle = (list: number[], setList: (v: number[]) => void, id: number) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const canSubmit =
    isMyTurn &&
    (offerCash > 0 ||
      requestCash > 0 ||
      offerProps.length > 0 ||
      requestProps.length > 0) &&
    offerCash <= from.cash &&
    requestCash <= target.cash;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Propose Trade"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] max-h-[85vh] flex flex-col rounded-xl bg-white text-slate-900 shadow-2xl border-2 border-[#083B5E] animate-modal-enter overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-[#083B5E] text-white flex items-center justify-between">
          <h2
            className="text-lg font-black"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Propose a Trade
          </h2>
          <div className="flex items-center gap-2">
            {typeof turnSecondsLeft === 'number' && (
              <span
                className={`px-2 py-0.5 rounded-md text-xs font-black tabular-nums ${
                  turnSecondsLeft <= 5
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'bg-white/15 text-[#FDE047]'
                }`}
              >
                {Math.max(0, Math.ceil(turnSecondsLeft))}s
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close trade"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex items-center gap-3">
            <label
              htmlFor="trade-partner"
              className="text-xs font-bold text-slate-600"
            >
              Trade with
            </label>
            <select
              id="trade-partner"
              value={target.id}
              onChange={(e) => {
                setTargetId(e.target.value);
                setRequestProps([]);
                setRequestCash(0);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-sm font-semibold"
            >
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.isAI ? ' (AI)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2 p-3 rounded-lg bg-emerald-50/60 border border-emerald-200">
              <div className="text-xs font-black text-[#15803D]">
                You offer ({from.name})
              </div>
              <label className="block text-[11px] font-semibold text-slate-600">
                Cash (max {formatKSh(from.cash)})
                <input
                  type="number"
                  min={0}
                  max={from.cash}
                  step={1000}
                  value={offerCash}
                  onChange={(e) =>
                    setOfferCash(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md bg-white border border-slate-300 text-sm font-bold tabular-nums"
                />
              </label>
              <div className="max-h-36 overflow-y-auto space-y-1">
                {myProps.map((sp) => (
                  <label
                    key={sp.index}
                    className="flex items-center gap-2 text-xs p-1.5 rounded hover:bg-emerald-100/70 cursor-pointer font-medium"
                  >
                    <input
                      type="checkbox"
                      checked={offerProps.includes(sp.index)}
                      onChange={() =>
                        toggle(offerProps, setOfferProps, sp.index)
                      }
                    />
                    <span className="truncate">{sp.name}</span>
                  </label>
                ))}
                {myProps.length === 0 && (
                  <div className="text-xs text-slate-400">No properties</div>
                )}
              </div>
            </div>

            <div className="space-y-2 p-3 rounded-lg bg-sky-50/70 border border-sky-200">
              <div className="text-xs font-black text-[#083B5E]">
                You request ({target.name})
              </div>
              <label className="block text-[11px] font-semibold text-slate-600">
                Cash (max {formatKSh(target.cash)})
                <input
                  type="number"
                  min={0}
                  max={target.cash}
                  step={1000}
                  value={requestCash}
                  onChange={(e) =>
                    setRequestCash(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md bg-white border border-slate-300 text-sm font-bold tabular-nums"
                />
              </label>
              <div className="max-h-36 overflow-y-auto space-y-1">
                {theirProps.map((sp) => (
                  <label
                    key={sp.index}
                    className="flex items-center gap-2 text-xs p-1.5 rounded hover:bg-sky-100/70 cursor-pointer font-medium"
                  >
                    <input
                      type="checkbox"
                      checked={requestProps.includes(sp.index)}
                      onChange={() =>
                        toggle(requestProps, setRequestProps, sp.index)
                      }
                    />
                    <span className="truncate">{sp.name}</span>
                  </label>
                ))}
                {theirProps.length === 0 && (
                  <div className="text-xs text-slate-400">No properties</div>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => {
                onPropose({
                  id: `tr_${Date.now()}`,
                  fromPlayerId: from.id,
                  toPlayerId: target.id,
                  offerCash,
                  requestCash,
                  offerProperties: offerProps,
                  requestProperties: requestProps,
                });
                onClose();
              }}
              className="btn-gloss-orange btn-gloss-active px-5 py-2 rounded-lg text-white text-xs font-black disabled:opacity-40 cursor-pointer"
            >
              Send Offer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Incoming Trade Modal ---------------- */
export function IncomingTradeModal({
  state,
  localPlayerId,
  onAccept,
  onReject,
}: {
  state: GameState;
  localPlayerId?: string;
  onAccept: () => void;
  onReject: () => void;
}) {
  if (state.pendingDecision?.type !== 'trade') return null;
  const { offer } = state.pendingDecision;
  const from = getPlayer(state, offer.fromPlayerId);
  const to = getPlayer(state, offer.toPlayerId);
  const canRespond = localPlayerId ? to.id === localPlayerId : !to.isAI;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Trade Offer"
        className="w-full max-w-[380px] rounded-xl bg-white text-slate-900 shadow-2xl border-2 border-[#083B5E] overflow-hidden animate-modal-enter"
      >
        <div className="px-5 py-3 bg-[#083B5E] text-white">
          <h2
            className="text-lg font-black"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Trade Offer for {to.name}
          </h2>
        </div>
        <div className="p-5 space-y-4">
          <div className="space-y-2.5 text-xs">
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
              <div className="font-black text-[#15803D] mb-1">
                {from.name} offers:
              </div>
              {offer.offerCash > 0 && (
                <div className="font-bold tabular-nums">
                  {formatKSh(offer.offerCash)}
                </div>
              )}
              {offer.offerProperties.map((idx) => (
                <div key={idx} className="font-semibold">
                  {BOARD_SPACES[idx].name}
                </div>
              ))}
            </div>
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
              <div className="font-black text-rose-700 mb-1">
                In exchange for:
              </div>
              {offer.requestCash > 0 && (
                <div className="font-bold tabular-nums">
                  {formatKSh(offer.requestCash)}
                </div>
              )}
              {offer.requestProperties.map((idx) => (
                <div key={idx} className="font-semibold">
                  {BOARD_SPACES[idx].name}
                </div>
              ))}
            </div>
          </div>
          {canRespond && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onAccept}
                className="btn-gloss-green btn-gloss-active py-2.5 rounded-lg text-white font-black text-xs cursor-pointer"
              >
                Accept Trade
              </button>
              <button
                type="button"
                onClick={onReject}
                className="py-2.5 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Decline
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Pause Modal ---------------- */
export function PauseModal({
  onResume,
  onRestart,
  onTitle,
}: {
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
        className="w-full max-w-[320px] rounded-2xl bg-[#083B5E] text-white border-2 border-sky-300/60 p-6 space-y-5 text-center shadow-2xl animate-modal-enter"
      >
        <h2
          className="text-2xl font-black tracking-wide"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Paused
        </h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="btn-gloss-green btn-gloss-active w-full py-2.5 rounded-lg text-white font-black text-sm cursor-pointer uppercase tracking-wide"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="btn-gloss-blue btn-gloss-active w-full py-2.5 rounded-lg text-white font-bold text-sm cursor-pointer"
          >
            Restart Game
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-sky-100 font-semibold text-sm cursor-pointer"
          >
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Victory / Game Over Modal ---------------- */
export function VictoryModal({
  snapshot,
  bestNetWorth,
  onPlayAgain,
  onTitle,
}: {
  snapshot: GameEndSnapshot;
  bestNetWorth: number;
  onPlayAgain: () => void;
  onTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Over"
        className="w-full max-w-[420px] rounded-2xl bg-[#083B5E] text-white border-2 border-[#FDE047] p-6 space-y-5 shadow-2xl animate-modal-enter"
      >
        <div className="text-center space-y-2">
          <div
            className="w-16 h-16 mx-auto rounded-full flex items-center justify-center border-[3px] border-[#FDE047] shadow-lg"
            style={{ backgroundColor: snapshot.winnerColor }}
          >
            <TokenIcon
              token={snapshot.winnerToken}
              color="#FFFFFF"
              className="w-8 h-8"
            />
          </div>
          <div className="text-xs font-black tracking-[0.2em] uppercase text-[#FDE047]">
            Winner
          </div>
          <h2
            className="text-3xl font-black leading-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {snapshot.winnerName}
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center py-3 border-y border-white/20">
          <div>
            <div className="text-[11px] text-sky-200">Net Worth</div>
            <div className="text-sm font-black tabular-nums text-white">
              {formatKSh(snapshot.winnerNetWorth)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-sky-200">Deeds</div>
            <div className="text-sm font-black tabular-nums text-white">
              {snapshot.winnerProperties}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-sky-200">Turns</div>
            <div className="text-sm font-black tabular-nums text-white">
              {snapshot.turnsPlayed}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          {snapshot.standings.map((s, idx) => (
            <div
              key={s.id}
              className="flex items-center justify-between text-xs py-1.5 px-3 rounded-lg bg-white/10"
            >
              <span className="font-semibold">
                {idx + 1}. {s.name}
                {s.bankrupt ? ' (Bankrupt)' : ''}
              </span>
              <span className="tabular-nums font-bold text-[#FDE047]">
                {s.bankrupt ? '—' : formatKSh(s.netWorth)}
              </span>
            </div>
          ))}
        </div>

        {bestNetWorth > 0 && (
          <div className="text-center text-xs font-bold text-[#FDE047] tabular-nums">
            Best Recorded Net Worth · {formatKSh(bestNetWorth)}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="btn-gloss-green btn-gloss-active w-full py-2.5 rounded-lg text-white font-black text-sm cursor-pointer uppercase tracking-wide"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2 rounded-lg text-sky-100 hover:bg-white/10 text-sm font-semibold cursor-pointer"
          >
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
}
