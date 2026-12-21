import { GameState, TokenId, TradeOffer } from './types';

export interface RoomMember {
  peerId: string;
  playerId: string;
  name: string;
  token: TokenId;
  color: string;
  connected: boolean;
  micOn: boolean;
  speaking: boolean;
}

export type MultiplayerAction =
  | { type: 'roll' }
  | { type: 'endTurn' }
  | { type: 'buy' }
  | { type: 'auction' }
  | { type: 'declineBuy' }
  | { type: 'bid'; amount: number }
  | { type: 'passAuction' }
  | { type: 'resolveCard' }
  | { type: 'payBail' }
  | { type: 'useJailCard' }
  | { type: 'buildHouse'; spaceIndex: number }
  | { type: 'sellHouse'; spaceIndex: number }
  | { type: 'mortgage'; spaceIndex: number }
  | { type: 'unmortgage'; spaceIndex: number }
  | { type: 'settleDebt' }
  | { type: 'bankrupt' }
  | { type: 'proposeTrade'; offer: TradeOffer }
  | { type: 'acceptTrade' }
  | { type: 'rejectTrade' }
  | { type: 'restart' };

export type ServerToClientMessage =
  | {
      type: 'room_joined';
      code: string;
      peerId: string;
      playerId: string;
      hostPeerId: string;
      members: RoomMember[];
      gameState: GameState | null;
      started: boolean;
      turnDeadlineAt?: number | null;
      turnDurationSeconds?: number;
    }
  | {
      type: 'room_update';
      code: string;
      hostPeerId: string;
      members: RoomMember[];
      gameState: GameState | null;
      started: boolean;
      lastRollTrigger?: number;
      turnDeadlineAt?: number | null;
      turnDurationSeconds?: number;
    }
  | {
      type: 'rtc_signal';
      fromPeerId: string;
      signal: unknown;
    }
  | {
      type: 'voice_state';
      peerId: string;
      micOn: boolean;
      speaking: boolean;
    }
  | {
      type: 'error';
      message: string;
    };

export type ClientToServerMessage =
  | { type: 'create_room'; name: string; token: TokenId; color: string }
  | { type: 'join_room'; code: string; name: string; token: TokenId; color: string }
  | { type: 'leave_room' }
  | { type: 'start_game' }
  | { type: 'action'; action: MultiplayerAction }
  | { type: 'rtc_signal'; toPeerId: string; signal: unknown }
  | { type: 'voice_state'; micOn: boolean; speaking: boolean };
