export type ColorGroup =
  | 'brown'
  | 'lightblue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkblue';

export type SpaceType =
  | 'go'
  | 'property'
  | 'chance'
  | 'harambee'
  | 'tax'
  | 'transit'
  | 'utility'
  | 'jail'
  | 'freeparking'
  | 'gotojail';

export type TokenId =
  | 'matatu'
  | 'shield'
  | 'acacia'
  | 'coffee'
  | 'elephant'
  | 'hat';

export interface BoardSpace {
  index: number;
  name: string;
  shortName: string;
  type: SpaceType;
  region?: string;
  colorGroup?: ColorGroup;
  price?: number;
  mortgageValue?: number;
  houseCost?: number;
  /** [base, 1H, 2H, 3H, 4H, Hotel] */
  rent?: [number, number, number, number, number, number];
  /** For tax spaces */
  taxAmount?: number;
  description?: string;
}

export interface PropertyState {
  ownerId: string | null;
  houses: number; // 0-4 houses, 5 = hotel
  mortgaged: boolean;
}

export type CardDeck = 'chance' | 'harambee';

export type CardEffectType =
  | 'collect'
  | 'pay'
  | 'moveTo'
  | 'moveRelative'
  | 'nearestTransit'
  | 'nearestUtility'
  | 'goToJail'
  | 'jailFree'
  | 'repairs'
  | 'collectFromEach'
  | 'payEach';

export interface CardDefinition {
  id: string;
  deck: CardDeck;
  title: string;
  text: string;
  effect: CardEffectType;
  amount?: number;
  targetIndex?: number;
  perHouse?: number;
  perHotel?: number;
}

export interface Player {
  id: string;
  name: string;
  token: TokenId;
  color: string;
  isAI: boolean;
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailFreeCards: number;
  bankrupt: boolean;
  doublesCount: number;
}

export interface PlayerSetupConfig {
  name: string;
  token: TokenId;
  color: string;
  isAI: boolean;
}

export type PendingDecision =
  | { type: 'buy'; spaceIndex: number; playerId: string }
  | {
      type: 'auction';
      spaceIndex: number;
      currentBid: number;
      highestBidderId: string | null;
      activePlayerIds: string[];
      currentBidderIndex: number;
    }
  | { type: 'card'; card: CardDefinition; playerId: string }
  | {
      type: 'debt';
      playerId: string;
      creditorId: string | null; // null = bank
      amount: number;
      reason: string;
    }
  | {
      type: 'trade';
      offer: TradeOffer;
    };

export interface TradeOffer {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  offerCash: number;
  requestCash: number;
  offerProperties: number[];
  requestProperties: number[];
}

export interface LogEntry {
  id: number;
  turn: number;
  text: string;
  tone: 'neutral' | 'money-in' | 'money-out' | 'property' | 'alert';
}

export type GamePhase = 'roll' | 'action' | 'endTurn' | 'gameover';

export interface GameState {
  players: Player[];
  properties: Record<number, PropertyState>;
  currentPlayerIndex: number;
  phase: GamePhase;
  turnNumber: number;
  lastDice: [number, number];
  hasRolledThisTurn: boolean;
  rolledDoubles: boolean;
  freeParkingPot: number;
  chanceDeck: string[];
  harambeeDeck: string[];
  pendingDecision: PendingDecision | null;
  log: LogEntry[];
  nextLogId: number;
  winnerId: string | null;
  housesAvailable: number;
  hotelsAvailable: number;
}

export interface GameEndSnapshot {
  winnerName: string;
  winnerToken: TokenId;
  winnerColor: string;
  winnerIsAI: boolean;
  winnerNetWorth: number;
  winnerCash: number;
  winnerProperties: number;
  turnsPlayed: number;
  standings: Array<{
    id: string;
    name: string;
    token: TokenId;
    color: string;
    cash: number;
    netWorth: number;
    propertiesCount: number;
    bankrupt: boolean;
  }>;
}
