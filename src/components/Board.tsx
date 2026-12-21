import {
  BOARD_SPACES,
  COLOR_GROUP_META,
  formatKSh,
  formatKShShort,
} from '../game/boardData';
import { BoardSpace, GameState, Player } from '../game/types';
import {
  FreeParkCornerIcon,
  GoToJailCornerIcon,
  JailCornerIcon,
  KiccCornerIcon,
  LawnTreeCluster,
  SpaceGlyph,
  TokenIcon,
} from './Icons';
import { Megaphone, PackageOpen } from 'lucide-react';

interface BoardProps {
  state: GameState;
  displayPositions: Record<string, number>;
  hoppingPlayerId: string | null;
  onSelectSpace: (spaceIndex: number) => void;
}

function getGridCoords(index: number): {
  row: number;
  col: number;
  side: 'bottom' | 'left' | 'top' | 'right' | 'corner';
} {
  if (index === 0) return { row: 11, col: 11, side: 'corner' };
  if (index >= 1 && index <= 9) return { row: 11, col: 11 - index, side: 'bottom' };
  if (index === 10) return { row: 11, col: 1, side: 'corner' };
  if (index >= 11 && index <= 19) return { row: 11 - (index - 10), col: 1, side: 'left' };
  if (index === 20) return { row: 1, col: 1, side: 'corner' };
  if (index >= 21 && index <= 29) return { row: 1, col: 1 + (index - 20), side: 'top' };
  if (index === 30) return { row: 1, col: 11, side: 'corner' };
  return { row: 1 + (index - 30), col: 11, side: 'right' };
}

function HouseMarkers({ houses }: { houses: number }) {
  if (houses <= 0) return null;
  if (houses === 5) {
    return (
      <span
        className="hotel-wood-3d inline-block w-3.5 h-2.5 rounded-[2px] border border-white"
        title="Hotel"
      />
    );
  }
  return (
    <span className="inline-flex items-center gap-[1.5px]" title={`${houses} house${houses > 1 ? 's' : ''}`}>
      {Array.from({ length: houses }).map((_, i) => (
        <span
          key={i}
          className="house-wood-3d inline-block w-[6px] h-[6px] rounded-[1px] border border-white"
        />
      ))}
    </span>
  );
}

function CornerContent({ space }: { space: BoardSpace }) {
  if (space.type === 'go') {
    return (
      <div className="flex flex-col items-center justify-start pt-1 h-full w-full text-center px-0.5">
        <span className="text-[6px] font-extrabold text-[#111827] tracking-[-0.02em] leading-none whitespace-nowrap">
          GO · KICC
        </span>
        <KiccCornerIcon className="w-6 h-6 mt-0.5" />
      </div>
    );
  }
  if (space.type === 'jail') {
    return (
      <div className="flex flex-col items-center justify-start pt-1 h-full w-full text-center px-0.5">
        <span className="text-[5.5px] font-extrabold text-[#111827] tracking-[-0.02em] leading-none whitespace-nowrap">
          JAIL / VISIT
        </span>
        <JailCornerIcon className="w-6 h-6 mt-0.5 -rotate-12" />
      </div>
    );
  }
  if (space.type === 'freeparking') {
    return (
      <div className="flex flex-col items-center justify-start pt-1 h-full w-full text-center px-0.5">
        <span className="text-[5.5px] font-extrabold text-[#111827] tracking-[-0.02em] leading-none whitespace-nowrap">
          FREE PARK
        </span>
        <FreeParkCornerIcon className="w-6 h-6 mt-0.5" />
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-start pt-1 h-full w-full text-center px-0.5">
      <span className="text-[5.5px] font-extrabold text-[#111827] tracking-[-0.02em] leading-none whitespace-nowrap">
        GO TO JAIL
      </span>
      <GoToJailCornerIcon className="w-6 h-6 mt-0.5" />
    </div>
  );
}

export function Board({
  state,
  displayPositions,
  hoppingPlayerId,
  onSelectSpace,
}: BoardProps) {
  const playersBySpace: Record<number, Player[]> = {};
  for (const p of state.players) {
    if (p.bankrupt) continue;
    const pos = displayPositions[p.id] ?? p.position;
    if (!playersBySpace[pos]) playersBySpace[pos] = [];
    playersBySpace[pos].push(p);
  }

  return (
    <div
      data-testid="monopoly-board"
      className="relative w-full max-w-[min(100%,49dvh)] mx-auto shrink-0 aspect-square bg-[#1C2A35] p-[2px] shadow-[0_10px_24px_rgba(0,0,0,0.42)] border-2 border-[#083B5E] select-none rounded-[4px]"
    >
      <div className="grid grid-cols-[1.52fr_repeat(9,1fr)_1.52fr] grid-rows-[1.52fr_repeat(9,1fr)_1.52fr] gap-[1.5px] w-full h-full bg-[#334155]">
        {/* Checkered Bright Green Center Lawn matching Reference */}
        <div
          className="lawn-checker relative overflow-hidden flex items-center justify-center"
          style={{ gridRow: '2 / 11', gridColumn: '2 / 11' }}
        >
          {/* Scattered glossy miniature trees */}
          <LawnTreeCluster className="absolute top-[22%] left-[44%] w-10 h-10 pointer-events-none" />
          <LawnTreeCluster className="absolute top-[16%] right-[16%] w-9 h-9 pointer-events-none" />
          <LawnTreeCluster className="absolute top-[42%] left-[25%] w-10 h-10 pointer-events-none" />
          <LawnTreeCluster className="absolute bottom-[25%] left-[42%] w-10 h-10 pointer-events-none" />
          <LawnTreeCluster className="absolute bottom-[28%] left-[12%] w-9 h-9 pointer-events-none" />

          {/* Diagonal subtle label like reference */}
          <div className="pointer-events-none select-none -rotate-[34deg] text-center">
            <div className="text-[22px] font-black tracking-wider text-white/30 uppercase leading-[0.95]">
              Keane
            </div>
            <div className="text-[11px] font-black tracking-[0.16em] text-white/25 uppercase leading-tight mt-0.5 whitespace-nowrap">
              Monopoly Business
            </div>
            {state.freeParkingPot > 0 && (
              <div className="mt-1.5 inline-block px-2.5 py-0.5 rounded bg-white/90 text-[#166534] text-[10px] font-bold tabular-nums shadow">
                Pot · {formatKSh(state.freeParkingPot)}
              </div>
            )}
          </div>

          {/* Top-left Angled Royal Blue HARAMBEE Deck */}
          <div className="absolute top-[7%] left-[2%] -rotate-[42deg] origin-center deck-blue-dashed rounded-[4px] p-[2.5px] w-[39%] max-w-[106px]">
            <div className="border-[1.5px] border-dashed border-white rounded-[2px] px-1 py-1.5 flex flex-col items-center justify-center text-white text-center">
              <PackageOpen className="w-3.5 h-3.5 mb-0.5 text-white" strokeWidth={2.2} />
              <span className="text-[7.5px] font-extrabold tracking-wide leading-none uppercase whitespace-nowrap">
                Harambee
              </span>
              <span className="text-[5.5px] text-blue-100 mt-0.5 tabular-nums whitespace-nowrap">
                {state.harambeeDeck.length} cards
              </span>
            </div>
          </div>

          {/* Bottom-right Angled Bright Red CHANCE Deck */}
          <div className="absolute bottom-[7%] right-[2%] -rotate-[42deg] origin-center deck-red-dashed rounded-[4px] p-[2.5px] w-[39%] max-w-[106px]">
            <div className="border-[1.5px] border-dashed border-white rounded-[2px] px-1 py-1.5 flex flex-col items-center justify-center text-white text-center">
              <Megaphone className="w-3.5 h-3.5 mb-0.5 text-white -rotate-12" strokeWidth={2.2} />
              <span className="text-[8px] font-extrabold tracking-wider leading-none uppercase whitespace-nowrap">
                Chance
              </span>
              <span className="text-[5.5px] text-red-100 mt-0.5 tabular-nums whitespace-nowrap">
                {state.chanceDeck.length} cards
              </span>
            </div>
          </div>
        </div>

        {/* All 40 White Property Squares */}
        {BOARD_SPACES.map((space) => {
          const { row, col, side } = getGridCoords(space.index);
          const prop = state.properties[space.index];
          const owner =
            prop?.ownerId
              ? state.players.find((p) => p.id === prop.ownerId) ?? null
              : null;
          const colorMeta = space.colorGroup
            ? COLOR_GROUP_META[space.colorGroup]
            : null;
          const occupants = playersBySpace[space.index] ?? [];
          const isMortgaged = Boolean(prop?.mortgaged);
          const isHorizontal = side === 'left' || side === 'right';

          const barPositionClass =
            side === 'bottom'
              ? 'top-0 left-0 right-0 h-[23%] flex items-center justify-center'
              : side === 'top'
              ? 'bottom-0 left-0 right-0 h-[23%] flex items-center justify-center'
              : side === 'left'
              ? 'top-0 bottom-0 right-0 w-[23%] flex flex-col items-center justify-center'
              : 'top-0 bottom-0 left-0 w-[23%] flex flex-col items-center justify-center';

          const contentPadding =
            side === 'bottom'
              ? 'pt-[27%] pb-0.5 px-0.5'
              : side === 'top'
              ? 'pb-[27%] pt-0.5 px-0.5'
              : side === 'left'
              ? 'pr-[27%] pl-0.5 py-0.5'
              : side === 'right'
              ? 'pl-[27%] pr-0.5 py-0.5'
              : '';

          return (
            <button
              key={space.index}
              type="button"
              onClick={() => onSelectSpace(space.index)}
              aria-label={`${space.name}${space.price ? `, ${formatKSh(space.price)}` : ''}${owner ? `, owned by ${owner.name}` : ''}`}
              style={{ gridRow: row, gridColumn: col }}
              className={`relative flex flex-col items-center justify-center text-center overflow-hidden transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
                isMortgaged
                  ? 'bg-[#CBD5E1] hover:bg-[#B8C4D4]'
                  : 'bg-[#FFFFFF] hover:bg-[#F1F5F9]'
              }`}
            >
              {side === 'corner' ? (
                <CornerContent space={space} />
              ) : (
                <>
                  {colorMeta && (
                    <div
                      className={`absolute ${barPositionClass} border-[#1E293B]/20`}
                      style={{ backgroundColor: colorMeta.hex }}
                    >
                      {prop && prop.houses > 0 && (
                        <HouseMarkers houses={prop.houses} />
                      )}
                    </div>
                  )}

                  <div
                    className={`flex flex-col items-center justify-center w-full h-full ${contentPadding} ${
                      isHorizontal ? 'leading-[1.02]' : 'leading-[1.02]'
                    }`}
                  >
                    {(space.type === 'transit' ||
                      space.type === 'utility' ||
                      space.type === 'chance' ||
                      space.type === 'harambee' ||
                      space.type === 'tax') && (
                      <SpaceGlyph
                        type={space.type}
                        className="w-2.5 h-2.5 mb-[1px] shrink-0"
                      />
                    )}
                    <span
                      className={`font-extrabold text-[#0F172A] max-w-full tracking-[-0.035em] leading-[1.02] text-center ${
                        space.shortName.includes(' ')
                          ? 'text-[4.8px] break-words'
                          : space.shortName.length >= 9
                          ? 'text-[4.3px] whitespace-nowrap'
                          : space.shortName.length >= 8
                          ? 'text-[4.5px] whitespace-nowrap'
                          : space.shortName.length >= 7
                          ? 'text-[5.1px] whitespace-nowrap'
                          : 'text-[5.6px] whitespace-nowrap'
                      }`}
                    >
                      {space.shortName}
                    </span>
                    {space.price && (
                      <span className="text-[5.2px] font-bold text-[#334155] tabular-nums mt-[1px] leading-none whitespace-nowrap">
                        {isMortgaged ? 'MORT' : formatKShShort(space.price)}
                      </span>
                    )}
                    {space.type === 'tax' && space.taxAmount && (
                      <span className="text-[5.2px] font-bold text-[#DC2626] tabular-nums mt-[1px] leading-none whitespace-nowrap">
                        -{formatKShShort(space.taxAmount)}
                      </span>
                    )}
                  </div>

                  {owner && (
                    <span
                      className={`absolute w-2 h-2 rounded-full border border-white shadow-sm ${
                        side === 'top' ? 'top-[2px] right-[2px]' : 'bottom-[2px] right-[2px]'
                      }`}
                      style={{ backgroundColor: owner.color }}
                      title={`Owned by ${owner.name}`}
                    />
                  )}
                </>
              )}

              {/* Active Player Tokens */}
              {occupants.length > 0 && (
                <div
                  className={`absolute z-20 flex flex-wrap items-center justify-center gap-[2px] pointer-events-none ${
                    side === 'top'
                      ? 'top-[2px] left-0 right-0'
                      : 'bottom-[2px] left-0 right-0'
                  }`}
                >
                  {occupants.map((p) => {
                    const isCurrent =
                      state.players[state.currentPlayerIndex]?.id === p.id;
                    const isHopping = hoppingPlayerId === p.id;
                    return (
                      <span
                        key={p.id}
                        className={`w-4 h-4 rounded-full flex items-center justify-center shadow-[0_3px_6px_rgba(0,0,0,0.45)] border-2 transition-transform ${
                          isCurrent ? 'border-[#FDE047] scale-110' : 'border-white'
                        } ${isHopping ? 'animate-token-hop' : ''}`}
                        style={{ backgroundColor: p.color }}
                        title={p.name}
                      >
                        <TokenIcon
                          token={p.token}
                          color="#FFFFFF"
                          className="w-2.5 h-2.5"
                        />
                      </span>
                    );
                  })}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
