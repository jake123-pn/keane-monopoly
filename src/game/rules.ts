import {
  BOARD_SPACES,
  CARDS_BY_ID,
  CHANCE_CARDS,
  formatKSh,
  getGroupSpaces,
  GO_SALARY,
  GO_TO_JAIL_POSITION,
  HARAMBEE_CARDS,
  JAIL_BAIL,
  JAIL_POSITION,
  STARTING_CASH,
  TOTAL_HOTELS,
  TOTAL_HOUSES,
} from './boardData';
import {
  BoardSpace,
  CardDeck,
  CardDefinition,
  ColorGroup,
  GameEndSnapshot,
  GameState,
  LogEntry,
  Player,
  PlayerSetupConfig,
  PropertyState,
  TradeOffer,
} from './types';

function cloneState(state: GameState): GameState {
  const properties: Record<number, PropertyState> = {};
  for (const key of Object.keys(state.properties)) {
    const idx = Number(key);
    properties[idx] = { ...state.properties[idx] };
  }
  return {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    properties,
    lastDice: [state.lastDice[0], state.lastDice[1]],
    chanceDeck: [...state.chanceDeck],
    harambeeDeck: [...state.harambeeDeck],
    pendingDecision: state.pendingDecision
      ? state.pendingDecision.type === 'auction'
        ? {
            ...state.pendingDecision,
            activePlayerIds: [...state.pendingDecision.activePlayerIds],
          }
        : state.pendingDecision.type === 'trade'
        ? {
            ...state.pendingDecision,
            offer: {
              ...state.pendingDecision.offer,
              offerProperties: [...state.pendingDecision.offer.offerProperties],
              requestProperties: [...state.pendingDecision.offer.requestProperties],
            },
          }
        : { ...state.pendingDecision }
      : null,
    log: [...state.log],
  };
}

export function addLog(
  state: GameState,
  text: string,
  tone: LogEntry['tone'] = 'neutral'
): void {
  const entry: LogEntry = {
    id: state.nextLogId,
    turn: state.turnNumber,
    text,
    tone,
  };
  state.nextLogId += 1;
  state.log.unshift(entry);
  if (state.log.length > 60) {
    state.log.length = 60;
  }
}

export function shuffleIds(ids: string[], rng: () => number = Math.random): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createInitialGameState(
  configs: PlayerSetupConfig[],
  rng: () => number = Math.random
): GameState {
  const players: Player[] = configs.map((cfg, idx) => ({
    id: `p${idx + 1}`,
    name: cfg.name.trim() || `Player ${idx + 1}`,
    token: cfg.token,
    color: cfg.color,
    isAI: cfg.isAI,
    cash: STARTING_CASH,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailFreeCards: 0,
    bankrupt: false,
    doublesCount: 0,
  }));

  const properties: Record<number, PropertyState> = {};
  for (const space of BOARD_SPACES) {
    if (
      space.type === 'property' ||
      space.type === 'transit' ||
      space.type === 'utility'
    ) {
      properties[space.index] = {
        ownerId: null,
        houses: 0,
        mortgaged: false,
      };
    }
  }

  const state: GameState = {
    players,
    properties,
    currentPlayerIndex: 0,
    phase: 'roll',
    turnNumber: 1,
    lastDice: [1, 1],
    hasRolledThisTurn: false,
    rolledDoubles: false,
    freeParkingPot: 0,
    chanceDeck: shuffleIds(
      CHANCE_CARDS.map((c) => c.id),
      rng
    ),
    harambeeDeck: shuffleIds(
      HARAMBEE_CARDS.map((c) => c.id),
      rng
    ),
    pendingDecision: null,
    log: [],
    nextLogId: 1,
    winnerId: null,
    housesAvailable: TOTAL_HOUSES,
    hotelsAvailable: TOTAL_HOTELS,
  };

  addLog(
    state,
    `Welcome to Keane Monopoly Business! ${players[0].name} rolls first.`,
    'neutral'
  );
  return state;
}

export function getPlayer(state: GameState, playerId: string): Player {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) throw new Error(`Unknown player: ${playerId}`);
  return p;
}

export function getCurrentPlayer(state: GameState): Player {
  return state.players[state.currentPlayerIndex];
}

export function rollDicePair(rng: () => number = Math.random): [number, number] {
  const d1 = Math.floor(rng() * 6) + 1;
  const d2 = Math.floor(rng() * 6) + 1;
  return [d1, d2];
}

export function ownsFullColorSet(
  playerId: string,
  group: ColorGroup,
  state: GameState
): boolean {
  const groupSpaces = getGroupSpaces(group);
  return groupSpaces.every((s) => state.properties[s.index]?.ownerId === playerId);
}

export function countOwnedTransit(playerId: string, state: GameState): number {
  return BOARD_SPACES.filter(
    (s) => s.type === 'transit' && state.properties[s.index]?.ownerId === playerId
  ).length;
}

export function countOwnedUtilities(playerId: string, state: GameState): number {
  return BOARD_SPACES.filter(
    (s) => s.type === 'utility' && state.properties[s.index]?.ownerId === playerId
  ).length;
}

export function calculateRent(
  space: BoardSpace,
  state: GameState,
  diceTotal: number,
  options?: { doubleTransit?: boolean; utilityMultiplier?: number }
): number {
  const prop = state.properties[space.index];
  if (!prop || !prop.ownerId || prop.mortgaged) return 0;

  if (space.type === 'property' && space.rent && space.colorGroup) {
    if (prop.houses > 0) {
      return space.rent[Math.min(prop.houses, 5)];
    }
    const base = space.rent[0];
    const hasSet = ownsFullColorSet(prop.ownerId, space.colorGroup, state);
    return hasSet ? base * 2 : base;
  }

  if (space.type === 'transit') {
    const owned = countOwnedTransit(prop.ownerId, state);
    const table = [0, 2500, 5000, 10000, 20000];
    const rent = table[Math.min(owned, 4)];
    return options?.doubleTransit ? rent * 2 : rent;
  }

  if (space.type === 'utility') {
    const owned = countOwnedUtilities(prop.ownerId, state);
    const mult = options?.utilityMultiplier ?? (owned >= 2 ? 1000 : 400);
    return diceTotal * mult;
  }

  return 0;
}

export function getPlayerProperties(playerId: string, state: GameState): BoardSpace[] {
  return BOARD_SPACES.filter(
    (s) => state.properties[s.index]?.ownerId === playerId
  );
}

export function isPlayersTurnToManage(
  playerId: string,
  state: GameState
): boolean {
  if (state.phase === 'gameover') return false;
  if (state.pendingDecision?.type === 'debt') {
    return state.pendingDecision.playerId === playerId;
  }
  return getCurrentPlayer(state).id === playerId;
}

export function canBuildHouse(
  playerId: string,
  spaceIndex: number,
  state: GameState
): { allowed: boolean; reason?: string } {
  if (!isPlayersTurnToManage(playerId, state)) {
    return { allowed: false, reason: 'Wait for your turn to build.' };
  }
  const space = BOARD_SPACES[spaceIndex];
  if (!space || space.type !== 'property' || !space.colorGroup || !space.houseCost) {
    return { allowed: false, reason: 'Cannot build on this space.' };
  }
  const prop = state.properties[spaceIndex];
  const player = getPlayer(state, playerId);
  if (!prop || prop.ownerId !== playerId) {
    return { allowed: false, reason: 'You do not own this property.' };
  }
  if (!ownsFullColorSet(playerId, space.colorGroup, state)) {
    return { allowed: false, reason: 'Own all properties in this colour group first.' };
  }
  const groupSpaces = getGroupSpaces(space.colorGroup);
  if (groupSpaces.some((s) => state.properties[s.index]?.mortgaged)) {
    return { allowed: false, reason: 'Unmortgage all properties in this group first.' };
  }
  if (prop.houses >= 5) {
    return { allowed: false, reason: 'Already developed with a hotel.' };
  }
  const minHouses = Math.min(...groupSpaces.map((s) => state.properties[s.index].houses));
  if (prop.houses > minHouses) {
    return { allowed: false, reason: 'Build evenly across the colour group.' };
  }
  if (prop.houses === 4) {
    if (state.hotelsAvailable <= 0) {
      return { allowed: false, reason: 'No hotels left in the bank.' };
    }
  } else {
    if (state.housesAvailable <= 0) {
      return { allowed: false, reason: 'No houses left in the bank.' };
    }
  }
  if (player.cash < space.houseCost) {
    return { allowed: false, reason: `Requires ${formatKSh(space.houseCost)}.` };
  }
  return { allowed: true };
}

export function canSellHouse(
  playerId: string,
  spaceIndex: number,
  state: GameState
): { allowed: boolean; reason?: string } {
  if (!isPlayersTurnToManage(playerId, state)) {
    return { allowed: false, reason: 'Wait for your turn to sell.' };
  }
  const space = BOARD_SPACES[spaceIndex];
  if (!space || space.type !== 'property' || !space.colorGroup) {
    return { allowed: false, reason: 'No buildings here.' };
  }
  const prop = state.properties[spaceIndex];
  if (!prop || prop.ownerId !== playerId || prop.houses <= 0) {
    return { allowed: false, reason: 'No buildings to sell.' };
  }
  const groupSpaces = getGroupSpaces(space.colorGroup);
  const maxHouses = Math.max(...groupSpaces.map((s) => state.properties[s.index].houses));
  if (prop.houses < maxHouses) {
    return { allowed: false, reason: 'Sell evenly across the colour group.' };
  }
  return { allowed: true };
}

export function canMortgage(
  playerId: string,
  spaceIndex: number,
  state: GameState
): { allowed: boolean; reason?: string } {
  if (!isPlayersTurnToManage(playerId, state)) {
    return { allowed: false, reason: 'Wait for your turn to mortgage.' };
  }
  const space = BOARD_SPACES[spaceIndex];
  const prop = state.properties[spaceIndex];
  if (!space || !prop || prop.ownerId !== playerId) {
    return { allowed: false, reason: 'You do not own this property.' };
  }
  if (prop.mortgaged) {
    return { allowed: false, reason: 'Already mortgaged.' };
  }
  if (space.colorGroup) {
    const hasBuildings = getGroupSpaces(space.colorGroup).some(
      (s) => state.properties[s.index].houses > 0
    );
    if (hasBuildings) {
      return { allowed: false, reason: 'Sell all buildings in this group first.' };
    }
  }
  return { allowed: true };
}

export function getUnmortgageCost(space: BoardSpace): number {
  const mv = space.mortgageValue ?? 0;
  return Math.round(mv * 1.1);
}

export function canUnmortgage(
  playerId: string,
  spaceIndex: number,
  state: GameState
): { allowed: boolean; reason?: string } {
  if (!isPlayersTurnToManage(playerId, state)) {
    return { allowed: false, reason: 'Wait for your turn to redeem.' };
  }
  const space = BOARD_SPACES[spaceIndex];
  const prop = state.properties[spaceIndex];
  const player = getPlayer(state, playerId);
  if (!space || !prop || prop.ownerId !== playerId) {
    return { allowed: false, reason: 'You do not own this property.' };
  }
  if (!prop.mortgaged) {
    return { allowed: false, reason: 'Property is not mortgaged.' };
  }
  const cost = getUnmortgageCost(space);
  if (player.cash < cost) {
    return { allowed: false, reason: `Requires ${formatKSh(cost)}.` };
  }
  return { allowed: true };
}

export function calculateNetWorth(playerId: string, state: GameState): number {
  const player = getPlayer(state, playerId);
  let total = player.cash;
  for (const space of BOARD_SPACES) {
    const prop = state.properties[space.index];
    if (prop && prop.ownerId === playerId) {
      total += prop.mortgaged ? (space.mortgageValue ?? 0) : (space.price ?? 0);
      if (prop.houses > 0 && space.houseCost) {
        total += prop.houses * space.houseCost;
      }
    }
  }
  return total;
}

export function getPlayerLiquidationValue(playerId: string, state: GameState): number {
  const player = getPlayer(state, playerId);
  let total = player.cash;
  for (const space of BOARD_SPACES) {
    const prop = state.properties[space.index];
    if (prop && prop.ownerId === playerId) {
      if (!prop.mortgaged) {
        total += space.mortgageValue ?? 0;
      }
      if (prop.houses > 0 && space.houseCost) {
        total += prop.houses * Math.floor(space.houseCost / 2);
      }
    }
  }
  return total;
}

function chargePlayer(
  state: GameState,
  playerId: string,
  amount: number,
  creditorId: string | null,
  reason: string
): void {
  const player = getPlayer(state, playerId);
  if (amount <= 0) return;

  if (player.cash >= amount) {
    player.cash -= amount;
    if (creditorId) {
      const creditor = getPlayer(state, creditorId);
      creditor.cash += amount;
      addLog(
        state,
        `${player.name} paid ${formatKSh(amount)} to ${creditor.name} (${reason}).`,
        'money-out'
      );
    } else {
      state.freeParkingPot += amount;
      addLog(
        state,
        `${player.name} paid ${formatKSh(amount)} (${reason}).`,
        'money-out'
      );
    }
  } else {
    state.pendingDecision = {
      type: 'debt',
      playerId,
      creditorId,
      amount,
      reason,
    };
    state.phase = 'action';
    addLog(
      state,
      `${player.name} owes ${formatKSh(amount)} (${reason}) and must raise funds.`,
      'alert'
    );
  }
}

export function sendToJail(state: GameState, playerId: string): void {
  const player = getPlayer(state, playerId);
  player.position = JAIL_POSITION;
  player.inJail = true;
  player.jailTurns = 0;
  player.doublesCount = 0;
  state.rolledDoubles = false;
  state.phase = 'endTurn';
  addLog(state, `${player.name} was sent to Kamiti Jail!`, 'alert');
}

function drawCard(state: GameState, deckType: CardDeck): CardDefinition {
  const deck = deckType === 'chance' ? state.chanceDeck : state.harambeeDeck;
  const sourceIds = (deckType === 'chance' ? CHANCE_CARDS : HARAMBEE_CARDS).map(
    (c) => c.id
  );
  if (deck.length === 0) {
    const reshuffled = shuffleIds(sourceIds);
    if (deckType === 'chance') state.chanceDeck = reshuffled;
    else state.harambeeDeck = reshuffled;
  }
  const activeDeck = deckType === 'chance' ? state.chanceDeck : state.harambeeDeck;
  const id = activeDeck.shift()!;
  // Keep card circulating except jail free (returned when used)
  const card = CARDS_BY_ID[id];
  if (card.effect !== 'jailFree') {
    activeDeck.push(id);
  }
  return card;
}

export function resolveLandingInternal(
  state: GameState,
  playerId: string,
  diceTotal: number,
  options?: { doubleTransit?: boolean; utilityMultiplier?: number }
): void {
  const player = getPlayer(state, playerId);
  const space = BOARD_SPACES[player.position];

  if (space.type === 'go') {
    state.phase = state.rolledDoubles ? 'roll' : 'endTurn';
    addLog(state, `${player.name} landed on GO (KICC).`, 'neutral');
    return;
  }

  if (space.type === 'freeparking') {
    if (state.freeParkingPot > 0) {
      const pot = state.freeParkingPot;
      player.cash += pot;
      state.freeParkingPot = 0;
      addLog(
        state,
        `${player.name} rested at Uhuru Park and collected ${formatKSh(pot)}!`,
        'money-in'
      );
    } else {
      addLog(state, `${player.name} rested at Uhuru Park.`, 'neutral');
    }
    state.phase = state.rolledDoubles ? 'roll' : 'endTurn';
    return;
  }

  if (space.type === 'jail') {
    addLog(state, `${player.name} is just visiting Kamiti Jail.`, 'neutral');
    state.phase = state.rolledDoubles ? 'roll' : 'endTurn';
    return;
  }

  if (space.type === 'gotojail') {
    sendToJail(state, playerId);
    return;
  }

  if (space.type === 'tax' && space.taxAmount) {
    chargePlayer(state, playerId, space.taxAmount, null, space.name);
    if (!state.pendingDecision) {
      state.phase = state.rolledDoubles ? 'roll' : 'endTurn';
    }
    return;
  }

  if (space.type === 'chance' || space.type === 'harambee') {
    const card = drawCard(state, space.type);
    state.pendingDecision = {
      type: 'card',
      card,
      playerId,
    };
    state.phase = 'action';
    addLog(
      state,
      `${player.name} drew ${space.type === 'chance' ? 'Chance' : 'Harambee'}: "${card.title}".`,
      'neutral'
    );
    return;
  }

  if (
    space.type === 'property' ||
    space.type === 'transit' ||
    space.type === 'utility'
  ) {
    const prop = state.properties[space.index];
    if (!prop.ownerId) {
      state.pendingDecision = {
        type: 'buy',
        spaceIndex: space.index,
        playerId,
      };
      state.phase = 'action';
      addLog(
        state,
        `${player.name} landed on unowned ${space.name} (${formatKSh(space.price ?? 0)}).`,
        'property'
      );
      return;
    }

    if (prop.ownerId === playerId) {
      addLog(state, `${player.name} landed on their own property ${space.name}.`, 'neutral');
      state.phase = state.rolledDoubles ? 'roll' : 'endTurn';
      return;
    }

    if (prop.mortgaged) {
      addLog(
        state,
        `${space.name} is mortgaged — no rent due.`,
        'neutral'
      );
      state.phase = state.rolledDoubles ? 'roll' : 'endTurn';
      return;
    }

    const rent = calculateRent(space, state, diceTotal, options);
    chargePlayer(state, playerId, rent, prop.ownerId, `rent at ${space.name}`);
    if (!state.pendingDecision) {
      state.phase = state.rolledDoubles ? 'roll' : 'endTurn';
    }
  }
}

export function applyDiceRoll(state: GameState, dice: [number, number]): GameState {
  const next = cloneState(state);
  if (next.phase !== 'roll' || next.pendingDecision) return next;

  const player = getCurrentPlayer(next);
  const [d1, d2] = dice;
  const total = d1 + d2;
  const isDoubles = d1 === d2;

  next.lastDice = [d1, d2];
  next.hasRolledThisTurn = true;
  next.rolledDoubles = isDoubles;

  addLog(
    next,
    `${player.name} rolled ${d1} + ${d2} = ${total}${isDoubles ? ' (Doubles!)' : ''}.`,
    'neutral'
  );

  if (player.inJail) {
    if (isDoubles) {
      player.inJail = false;
      player.jailTurns = 0;
      next.rolledDoubles = false; // classic rule: no extra turn after rolling out of jail
      addLog(next, `${player.name} rolled doubles and left Kamiti Jail!`, 'money-in');
      const newPos = (player.position + total) % 40;
      player.position = newPos;
      resolveLandingInternal(next, player.id, total);
      return next;
    }
    player.jailTurns += 1;
    if (player.jailTurns >= 3) {
      addLog(
        next,
        `${player.name} completed 3 turns in Kamiti Jail and pays ${formatKSh(JAIL_BAIL)} bail.`,
        'alert'
      );
      player.inJail = false;
      player.jailTurns = 0;
      player.position = (player.position + total) % 40;
      chargePlayer(next, player.id, JAIL_BAIL, null, 'Kamiti Jail bail');
      if (!next.pendingDecision) {
        resolveLandingInternal(next, player.id, total);
      }
      return next;
    }
    addLog(
      next,
      `${player.name} stayed in Kamiti Jail (attempt ${player.jailTurns}/3).`,
      'neutral'
    );
    next.phase = 'endTurn';
    return next;
  }

  if (isDoubles) {
    player.doublesCount += 1;
    if (player.doublesCount >= 3) {
      addLog(next, `${player.name} rolled 3 doubles in a row!`, 'alert');
      sendToJail(next, player.id);
      return next;
    }
  } else {
    player.doublesCount = 0;
  }

  const oldPos = player.position;
  const newPos = (oldPos + total) % 40;
  if (oldPos + total >= 40) {
    player.cash += GO_SALARY;
    addLog(
      next,
      `${player.name} passed GO (KICC) and collected ${formatKSh(GO_SALARY)}!`,
      'money-in'
    );
  }
  player.position = newPos;
  resolveLandingInternal(next, player.id, total);
  return next;
}

export function resolvePendingCard(state: GameState): GameState {
  const next = cloneState(state);
  if (next.pendingDecision?.type !== 'card') return next;
  const { card, playerId } = next.pendingDecision;
  const player = getPlayer(next, playerId);
  next.pendingDecision = null;

  switch (card.effect) {
    case 'collect': {
      const amt = card.amount ?? 0;
      player.cash += amt;
      addLog(next, `${player.name} collected ${formatKSh(amt)} (${card.title}).`, 'money-in');
      next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
      break;
    }
    case 'pay': {
      const amt = card.amount ?? 0;
      chargePlayer(next, playerId, amt, null, card.title);
      if (!next.pendingDecision) {
        next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
      }
      break;
    }
    case 'jailFree': {
      player.jailFreeCards += 1;
      addLog(next, `${player.name} kept a Get Out of Kamiti Free card.`, 'money-in');
      next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
      break;
    }
    case 'goToJail': {
      sendToJail(next, playerId);
      break;
    }
    case 'moveTo': {
      const target = card.targetIndex ?? 0;
      const passedGo = target < player.position || (target === 0 && player.position !== 0);
      if (passedGo && target !== GO_TO_JAIL_POSITION) {
        player.cash += GO_SALARY;
        addLog(
          next,
          `${player.name} passed GO (KICC) and collected ${formatKSh(GO_SALARY)}.`,
          'money-in'
        );
      }
      player.position = target;
      resolveLandingInternal(next, playerId, next.lastDice[0] + next.lastDice[1]);
      break;
    }
    case 'moveRelative': {
      const delta = card.amount ?? 0;
      const target = (player.position + delta + 40) % 40;
      player.position = target;
      resolveLandingInternal(next, playerId, next.lastDice[0] + next.lastDice[1]);
      break;
    }
    case 'nearestTransit': {
      const transits = [5, 15, 25, 35];
      const nextTransit =
        transits.find((idx) => idx > player.position) ?? transits[0];
      if (nextTransit < player.position) {
        player.cash += GO_SALARY;
        addLog(
          next,
          `${player.name} passed GO (KICC) and collected ${formatKSh(GO_SALARY)}.`,
          'money-in'
        );
      }
      player.position = nextTransit;
      resolveLandingInternal(next, playerId, next.lastDice[0] + next.lastDice[1], {
        doubleTransit: true,
      });
      break;
    }
    case 'nearestUtility': {
      const utils = [12, 28];
      const nextUtil = utils.find((idx) => idx > player.position) ?? utils[0];
      if (nextUtil < player.position) {
        player.cash += GO_SALARY;
        addLog(
          next,
          `${player.name} passed GO (KICC) and collected ${formatKSh(GO_SALARY)}.`,
          'money-in'
        );
      }
      player.position = nextUtil;
      resolveLandingInternal(next, playerId, next.lastDice[0] + next.lastDice[1], {
        utilityMultiplier: 1000,
      });
      break;
    }
    case 'repairs': {
      let houses = 0;
      let hotels = 0;
      for (const prop of Object.values(next.properties)) {
        if (prop.ownerId === playerId) {
          if (prop.houses === 5) hotels += 1;
          else houses += prop.houses;
        }
      }
      const total = houses * (card.perHouse ?? 0) + hotels * (card.perHotel ?? 0);
      if (total > 0) {
        chargePlayer(next, playerId, total, null, card.title);
      } else {
        addLog(next, `${player.name} owns no buildings — nothing due.`, 'neutral');
      }
      if (!next.pendingDecision) {
        next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
      }
      break;
    }
    case 'collectFromEach': {
      const per = card.amount ?? 0;
      let collected = 0;
      for (const other of next.players) {
        if (other.id !== playerId && !other.bankrupt) {
          const paid = Math.min(other.cash, per);
          other.cash -= paid;
          collected += paid;
        }
      }
      player.cash += collected;
      addLog(
        next,
        `${player.name} collected ${formatKSh(collected)} from other players.`,
        'money-in'
      );
      next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
      break;
    }
    case 'payEach': {
      const per = card.amount ?? 0;
      const others = next.players.filter((p) => p.id !== playerId && !p.bankrupt);
      const total = others.length * per;
      if (player.cash >= total) {
        player.cash -= total;
        for (const o of others) o.cash += per;
        addLog(
          next,
          `${player.name} paid ${formatKSh(per)} to each player (${formatKSh(total)} total).`,
          'money-out'
        );
        next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
      } else {
        chargePlayer(next, playerId, total, null, card.title);
      }
      break;
    }
  }

  return next;
}

export function buyProperty(state: GameState): GameState {
  const next = cloneState(state);
  if (next.pendingDecision?.type !== 'buy') return next;
  const { spaceIndex, playerId } = next.pendingDecision;
  const space = BOARD_SPACES[spaceIndex];
  const player = getPlayer(next, playerId);
  const price = space.price ?? 0;
  if (player.cash < price) return next;

  player.cash -= price;
  next.properties[spaceIndex].ownerId = playerId;
  next.pendingDecision = null;
  next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
  addLog(
    next,
    `${player.name} bought ${space.name} for ${formatKSh(price)}.`,
    'property'
  );
  return next;
}

export function startAuction(state: GameState): GameState {
  const next = cloneState(state);
  if (next.pendingDecision?.type !== 'buy') return next;
  const { spaceIndex } = next.pendingDecision;
  const space = BOARD_SPACES[spaceIndex];
  const activePlayerIds = next.players
    .filter((p) => !p.bankrupt)
    .map((p) => p.id);

  if (activePlayerIds.length <= 1) {
    next.pendingDecision = null;
    next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
    return next;
  }

  next.pendingDecision = {
    type: 'auction',
    spaceIndex,
    currentBid: Math.max(1000, Math.floor((space.price ?? 2000) * 0.25 / 500) * 500),
    highestBidderId: null,
    activePlayerIds,
    currentBidderIndex: 0,
  };
  addLog(next, `${space.name} went to auction!`, 'property');
  return next;
}

export function placeAuctionBid(state: GameState, playerId: string, amount: number): GameState {
  const next = cloneState(state);
  if (next.pendingDecision?.type !== 'auction') return next;
  const auc = next.pendingDecision;
  const player = getPlayer(next, playerId);
  const minBid = auc.highestBidderId ? auc.currentBid + 500 : auc.currentBid;
  if (amount < minBid || player.cash < amount) return next;

  auc.currentBid = amount;
  auc.highestBidderId = playerId;
  auc.currentBidderIndex = (auc.currentBidderIndex + 1) % auc.activePlayerIds.length;
  addLog(next, `${player.name} bid ${formatKSh(amount)}.`, 'neutral');
  return next;
}

export function passAuction(state: GameState, playerId: string): GameState {
  const next = cloneState(state);
  if (next.pendingDecision?.type !== 'auction') return next;
  const auc = next.pendingDecision;
  const idx = auc.activePlayerIds.indexOf(playerId);
  if (idx === -1) return next;

  auc.activePlayerIds.splice(idx, 1);
  if (auc.activePlayerIds.length === 0) {
    addLog(next, `Auction ended with no buyer.`, 'neutral');
    next.pendingDecision = null;
    next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
    return next;
  }

  if (
    auc.activePlayerIds.length === 1 &&
    auc.highestBidderId === auc.activePlayerIds[0]
  ) {
    const winner = getPlayer(next, auc.highestBidderId);
    const space = BOARD_SPACES[auc.spaceIndex];
    winner.cash -= auc.currentBid;
    next.properties[auc.spaceIndex].ownerId = winner.id;
    addLog(
      next,
      `${winner.name} won ${space.name} at auction for ${formatKSh(auc.currentBid)}!`,
      'property'
    );
    next.pendingDecision = null;
    next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
    return next;
  }

  if (idx < auc.currentBidderIndex) {
    auc.currentBidderIndex = Math.max(0, auc.currentBidderIndex - 1);
  }
  auc.currentBidderIndex %= auc.activePlayerIds.length;
  return next;
}

export function skipPropertyWithoutAuction(state: GameState): GameState {
  const next = cloneState(state);
  if (next.pendingDecision?.type !== 'buy') return next;
  const space = BOARD_SPACES[next.pendingDecision.spaceIndex];
  const player = getPlayer(next, next.pendingDecision.playerId);
  addLog(next, `${player.name} declined ${space.name}.`, 'neutral');
  next.pendingDecision = null;
  next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
  return next;
}

export function buildHouse(
  state: GameState,
  playerId: string,
  spaceIndex: number
): GameState {
  const check = canBuildHouse(playerId, spaceIndex, state);
  if (!check.allowed) return state;

  const next = cloneState(state);
  const space = BOARD_SPACES[spaceIndex];
  const prop = next.properties[spaceIndex];
  const player = getPlayer(next, playerId);
  const cost = space.houseCost!;

  player.cash -= cost;
  if (prop.houses === 4) {
    prop.houses = 5;
    next.hotelsAvailable -= 1;
    next.housesAvailable += 4;
    addLog(next, `${player.name} built a hotel on ${space.name}!`, 'property');
  } else {
    prop.houses += 1;
    next.housesAvailable -= 1;
    addLog(
      next,
      `${player.name} built house #${prop.houses} on ${space.name}.`,
      'property'
    );
  }
  return next;
}

export function sellHouse(
  state: GameState,
  playerId: string,
  spaceIndex: number
): GameState {
  const check = canSellHouse(playerId, spaceIndex, state);
  if (!check.allowed) return state;

  const next = cloneState(state);
  const space = BOARD_SPACES[spaceIndex];
  const prop = next.properties[spaceIndex];
  const player = getPlayer(next, playerId);
  const refund = Math.floor((space.houseCost ?? 0) / 2);

  if (prop.houses === 5) {
    prop.houses = 4;
    next.hotelsAvailable += 1;
    next.housesAvailable = Math.max(0, next.housesAvailable - 4);
  } else {
    prop.houses -= 1;
    next.housesAvailable += 1;
  }
  player.cash += refund;
  addLog(
    next,
    `${player.name} sold a building on ${space.name} for ${formatKSh(refund)}.`,
    'money-in'
  );
  return next;
}

export function mortgageProperty(
  state: GameState,
  playerId: string,
  spaceIndex: number
): GameState {
  const check = canMortgage(playerId, spaceIndex, state);
  if (!check.allowed) return state;

  const next = cloneState(state);
  const space = BOARD_SPACES[spaceIndex];
  const player = getPlayer(next, playerId);
  const mv = space.mortgageValue ?? 0;

  next.properties[spaceIndex].mortgaged = true;
  player.cash += mv;
  addLog(
    next,
    `${player.name} mortgaged ${space.name} for ${formatKSh(mv)}.`,
    'money-in'
  );
  return next;
}

export function unmortgageProperty(
  state: GameState,
  playerId: string,
  spaceIndex: number
): GameState {
  const check = canUnmortgage(playerId, spaceIndex, state);
  if (!check.allowed) return state;

  const next = cloneState(state);
  const space = BOARD_SPACES[spaceIndex];
  const player = getPlayer(next, playerId);
  const cost = getUnmortgageCost(space);

  next.properties[spaceIndex].mortgaged = false;
  player.cash -= cost;
  addLog(
    next,
    `${player.name} unmortgaged ${space.name} for ${formatKSh(cost)}.`,
    'money-out'
  );
  return next;
}

export function payJailBail(state: GameState, playerId: string): GameState {
  const next = cloneState(state);
  const player = getPlayer(next, playerId);
  if (!player.inJail || player.cash < JAIL_BAIL) return next;
  player.cash -= JAIL_BAIL;
  next.freeParkingPot += JAIL_BAIL;
  player.inJail = false;
  player.jailTurns = 0;
  addLog(
    next,
    `${player.name} paid ${formatKSh(JAIL_BAIL)} bail to leave Kamiti Jail.`,
    'money-out'
  );
  return next;
}

export function useJailFreeCard(state: GameState, playerId: string): GameState {
  const next = cloneState(state);
  const player = getPlayer(next, playerId);
  if (!player.inJail || player.jailFreeCards <= 0) return next;
  player.jailFreeCards -= 1;
  player.inJail = false;
  player.jailTurns = 0;
  // Return card to chance deck bottom
  next.chanceDeck.push('ch_jailfree');
  addLog(next, `${player.name} used a Get Out of Kamiti Free card!`, 'money-in');
  return next;
}

export function settleDebt(state: GameState): GameState {
  const next = cloneState(state);
  if (next.pendingDecision?.type !== 'debt') return next;
  const { playerId, creditorId, amount, reason } = next.pendingDecision;
  const player = getPlayer(next, playerId);
  if (player.cash < amount) return next;

  player.cash -= amount;
  if (creditorId) {
    getPlayer(next, creditorId).cash += amount;
    addLog(
      next,
      `${player.name} settled ${formatKSh(amount)} debt to ${getPlayer(next, creditorId).name} (${reason}).`,
      'money-out'
    );
  } else {
    next.freeParkingPot += amount;
    addLog(
      next,
      `${player.name} settled ${formatKSh(amount)} debt (${reason}).`,
      'money-out'
    );
  }
  next.pendingDecision = null;
  next.phase = next.rolledDoubles ? 'roll' : 'endTurn';
  return next;
}

export function declareBankruptcy(
  state: GameState,
  playerId: string,
  creditorId: string | null
): GameState {
  const next = cloneState(state);
  const player = getPlayer(next, playerId);
  player.bankrupt = true;

  if (creditorId) {
    const creditor = getPlayer(next, creditorId);
    creditor.cash += Math.max(0, player.cash);
    creditor.jailFreeCards += player.jailFreeCards;
    for (const space of BOARD_SPACES) {
      const prop = next.properties[space.index];
      if (prop && prop.ownerId === playerId) {
        prop.ownerId = creditorId;
        if (prop.houses > 0) {
          if (prop.houses === 5) next.hotelsAvailable += 1;
          else next.housesAvailable += prop.houses;
          prop.houses = 0;
        }
      }
    }
    addLog(
      next,
      `${player.name} went bankrupt! Assets transferred to ${creditor.name}.`,
      'alert'
    );
  } else {
    for (const space of BOARD_SPACES) {
      const prop = next.properties[space.index];
      if (prop && prop.ownerId === playerId) {
        prop.ownerId = null;
        prop.mortgaged = false;
        if (prop.houses > 0) {
          if (prop.houses === 5) next.hotelsAvailable += 1;
          else next.housesAvailable += prop.houses;
          prop.houses = 0;
        }
      }
    }
    addLog(
      next,
      `${player.name} went bankrupt! Properties returned to the bank.`,
      'alert'
    );
  }

  player.cash = 0;
  player.jailFreeCards = 0;
  next.pendingDecision = null;

  const winner = checkWinner(next);
  if (winner) {
    next.winnerId = winner.id;
    next.phase = 'gameover';
    addLog(next, `${winner.name} wins Keane Monopoly Business!`, 'money-in');
  } else {
    next.rolledDoubles = false;
    next.phase = 'endTurn';
    // Advance immediately if current player went bankrupt
    if (getCurrentPlayer(next).id === playerId) {
      return endTurn(next);
    }
  }
  return next;
}

export function proposeTrade(state: GameState, offer: TradeOffer): GameState {
  if (state.pendingDecision || !isPlayersTurnToManage(offer.fromPlayerId, state)) {
    return state;
  }
  const next = cloneState(state);
  const from = getPlayer(next, offer.fromPlayerId);
  const to = getPlayer(next, offer.toPlayerId);
  if (from.bankrupt || to.bankrupt || from.id === to.id) return state;
  if (from.cash < offer.offerCash || to.cash < offer.requestCash) return state;
  next.pendingDecision = { type: 'trade', offer };
  addLog(next, `${from.name} proposed a trade to ${to.name}.`, 'property');
  return next;
}

export function acceptTrade(state: GameState): GameState {
  const next = cloneState(state);
  if (next.pendingDecision?.type !== 'trade') return next;
  const { offer } = next.pendingDecision;
  const from = getPlayer(next, offer.fromPlayerId);
  const to = getPlayer(next, offer.toPlayerId);

  if (from.cash < offer.offerCash || to.cash < offer.requestCash) {
    next.pendingDecision = null;
    return next;
  }

  from.cash -= offer.offerCash;
  to.cash += offer.offerCash;
  to.cash -= offer.requestCash;
  from.cash += offer.requestCash;

  for (const idx of offer.offerProperties) {
    if (next.properties[idx]?.ownerId === from.id) {
      next.properties[idx].ownerId = to.id;
    }
  }
  for (const idx of offer.requestProperties) {
    if (next.properties[idx]?.ownerId === to.id) {
      next.properties[idx].ownerId = from.id;
    }
  }

  addLog(next, `${to.name} accepted ${from.name}'s trade!`, 'property');
  next.pendingDecision = null;
  return next;
}

export function rejectTrade(state: GameState): GameState {
  const next = cloneState(state);
  if (next.pendingDecision?.type !== 'trade') return next;
  const { offer } = next.pendingDecision;
  addLog(
    next,
    `${getPlayer(next, offer.toPlayerId).name} declined the trade.`,
    'neutral'
  );
  next.pendingDecision = null;
  return next;
}

export function checkWinner(state: GameState): Player | null {
  const alive = state.players.filter((p) => !p.bankrupt);
  return alive.length === 1 ? alive[0] : null;
}

export function endTurn(state: GameState): GameState {
  const next = cloneState(state);
  const winner = checkWinner(next);
  if (winner) {
    next.winnerId = winner.id;
    next.phase = 'gameover';
    return next;
  }

  let idx = next.currentPlayerIndex;
  for (let i = 0; i < next.players.length; i++) {
    idx = (idx + 1) % next.players.length;
    if (!next.players[idx].bankrupt) break;
  }

  next.currentPlayerIndex = idx;
  next.phase = 'roll';
  next.hasRolledThisTurn = false;
  next.rolledDoubles = false;
  next.turnNumber += 1;
  next.players[idx].doublesCount = 0;
  return next;
}

export function resolveTurnTimeout(state: GameState): GameState {
  if (state.phase === 'gameover') return state;
  const current = getCurrentPlayer(state);
  let next = state;
  const pd = next.pendingDecision;

  if (pd) {
    if (pd.type === 'auction') {
      const bidderId = pd.activePlayerIds[pd.currentBidderIndex];
      const bidder = getPlayer(next, bidderId);
      const passed = passAuction(next, bidderId);
      const logged = cloneState(passed);
      addLog(logged, `${bidder.name} ran out of time and passed the auction.`, 'alert');
      if (logged.pendingDecision?.type === 'auction') {
        return logged;
      }
      return endTurn(logged);
    }

    if (pd.type === 'trade') {
      const target = getPlayer(next, pd.offer.toPlayerId);
      const rejected = rejectTrade(next);
      const logged = cloneState(rejected);
      addLog(logged, `Trade to ${target.name} expired after time limit.`, 'alert');
      return logged;
    }

    if (pd.type === 'buy') {
      const declined = skipPropertyWithoutAuction(next);
      const logged = cloneState(declined);
      addLog(logged, `${current.name} ran out of time — property skipped.`, 'alert');
      return endTurn(logged);
    }

    if (pd.type === 'card') {
      next = resolvePendingCard(next);
      if (!next.pendingDecision) {
        const logged = cloneState(next);
        addLog(logged, `${current.name} ran out of time — card applied.`, 'alert');
        return endTurn(logged);
      }
    }

    if (next.pendingDecision?.type === 'buy') {
      const declined = skipPropertyWithoutAuction(next);
      const logged = cloneState(declined);
      addLog(logged, `${current.name} ran out of time — turn ended.`, 'alert');
      return endTurn(logged);
    }

    if (next.pendingDecision?.type === 'debt') {
      const debt = next.pendingDecision;
      let debtorId = debt.playerId;
      for (let guard = 0; guard < 80; guard++) {
        const dpd = next.pendingDecision;
        if (!dpd || dpd.type !== 'debt') break;
        const debtor = getPlayer(next, dpd.playerId);
        if (debtor.cash >= dpd.amount) {
          next = settleDebt(next);
          break;
        }
        let sold = false;
        for (const s of BOARD_SPACES) {
          if (canSellHouse(debtor.id, s.index, next).allowed) {
            next = sellHouse(next, debtor.id, s.index);
            sold = true;
            break;
          }
        }
        if (sold) continue;
        let mortgaged = false;
        for (const s of BOARD_SPACES) {
          if (canMortgage(debtor.id, s.index, next).allowed) {
            next = mortgageProperty(next, debtor.id, s.index);
            mortgaged = true;
            break;
          }
        }
        if (mortgaged) continue;
        return declareBankruptcy(next, debtorId, dpd.creditorId);
      }
      if (next.phase === 'gameover') return next;
      const logged = cloneState(next);
      addLog(logged, `${getPlayer(logged, debtorId).name} ran out of time — debt auto-settled.`, 'alert');
      return endTurn(logged);
    }
  }

  const logged = cloneState(next);
  addLog(logged, `${current.name} ran out of time (30s limit) — turn skipped.`, 'alert');
  return endTurn(logged);
}

export function evaluateTradeForAI(offer: TradeOffer, state: GameState): boolean {
  let gainValue = offer.offerCash;
  let giveValue = offer.requestCash;
  for (const idx of offer.offerProperties) {
    const s = BOARD_SPACES[idx];
    const p = state.properties[idx];
    gainValue += (p.mortgaged ? s.mortgageValue ?? 0 : s.price ?? 0) * 1.05;
  }
  for (const idx of offer.requestProperties) {
    const s = BOARD_SPACES[idx];
    const p = state.properties[idx];
    giveValue += (p.mortgaged ? s.mortgageValue ?? 0 : s.price ?? 0) * 1.15;
  }
  return gainValue >= giveValue;
}

export type AIMove =
  | { type: 'roll' }
  | { type: 'payBail' }
  | { type: 'useJailCard' }
  | { type: 'buy' }
  | { type: 'auction' }
  | { type: 'bid'; amount: number }
  | { type: 'passAuction' }
  | { type: 'resolveCard' }
  | { type: 'settleDebt' }
  | { type: 'sellHouse'; spaceIndex: number }
  | { type: 'mortgage'; spaceIndex: number }
  | { type: 'bankrupt' }
  | { type: 'buildHouse'; spaceIndex: number }
  | { type: 'acceptTrade' }
  | { type: 'rejectTrade' }
  | { type: 'endTurn' };

export function decideAIAction(state: GameState): AIMove | null {
  if (state.phase === 'gameover') return null;

  // Handle pending decisions first
  const pd = state.pendingDecision;
  if (pd) {
    if (pd.type === 'trade') {
      const target = getPlayer(state, pd.offer.toPlayerId);
      if (!target.isAI) return null;
      return evaluateTradeForAI(pd.offer, state)
        ? { type: 'acceptTrade' }
        : { type: 'rejectTrade' };
    }
    if (pd.type === 'card') {
      const player = getPlayer(state, pd.playerId);
      return player.isAI ? { type: 'resolveCard' } : null;
    }
    if (pd.type === 'buy') {
      const player = getPlayer(state, pd.playerId);
      if (!player.isAI) return null;
      const space = BOARD_SPACES[pd.spaceIndex];
      const price = space.price ?? 0;
      const reserve = 15000;
      // Always buy if cash stays comfortably above reserve, or completes a set
      const completesSet =
        space.colorGroup &&
        getGroupSpaces(space.colorGroup).filter(
          (s) => s.index !== space.index && state.properties[s.index].ownerId === player.id
        ).length ===
          getGroupSpaces(space.colorGroup).length - 1;
      if (player.cash >= price && (player.cash - price >= reserve || completesSet)) {
        return { type: 'buy' };
      }
      if (player.cash >= price * 1.1) {
        return { type: 'buy' };
      }
      return { type: 'auction' };
    }
    if (pd.type === 'auction') {
      const activeId = pd.activePlayerIds[pd.currentBidderIndex];
      const bidder = getPlayer(state, activeId);
      if (!bidder.isAI) return null;
      const space = BOARD_SPACES[pd.spaceIndex];
      const maxWilling = Math.floor((space.price ?? 10000) * 0.9);
      const nextBid = pd.highestBidderId ? pd.currentBid + 500 : pd.currentBid;
      if (nextBid <= maxWilling && bidder.cash >= nextBid + 5000) {
        return { type: 'bid', amount: nextBid };
      }
      return { type: 'passAuction' };
    }
    if (pd.type === 'debt') {
      const debtor = getPlayer(state, pd.playerId);
      if (!debtor.isAI) return null;
      if (debtor.cash >= pd.amount) return { type: 'settleDebt' };
      // Try selling a house first
      for (const s of BOARD_SPACES) {
        if (canSellHouse(debtor.id, s.index, state).allowed) {
          return { type: 'sellHouse', spaceIndex: s.index };
        }
      }
      // Try mortgaging
      for (const s of BOARD_SPACES) {
        if (canMortgage(debtor.id, s.index, state).allowed) {
          return { type: 'mortgage', spaceIndex: s.index };
        }
      }
      return { type: 'bankrupt' };
    }
  }

  const current = getCurrentPlayer(state);
  if (!current.isAI) return null;

  if (state.phase === 'roll') {
    if (current.inJail) {
      if (current.jailFreeCards > 0) return { type: 'useJailCard' };
      if (current.cash >= 40000) return { type: 'payBail' };
    }
    return { type: 'roll' };
  }

  if (state.phase === 'endTurn') {
    // Consider building a house if wealthy
    for (const s of BOARD_SPACES) {
      const check = canBuildHouse(current.id, s.index, state);
      if (check.allowed && current.cash - (s.houseCost ?? 0) >= 35000) {
        return { type: 'buildHouse', spaceIndex: s.index };
      }
    }
    return { type: 'endTurn' };
  }

  return null;
}

export function buildEndSnapshot(state: GameState): GameEndSnapshot {
  const standings = state.players
    .map((p) => ({
      id: p.id,
      name: p.name,
      token: p.token,
      color: p.color,
      cash: p.cash,
      netWorth: p.bankrupt ? 0 : calculateNetWorth(p.id, state),
      propertiesCount: getPlayerProperties(p.id, state).length,
      bankrupt: p.bankrupt,
    }))
    .sort((a, b) => {
      if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
      return b.netWorth - a.netWorth;
    });

  const winner =
    (state.winnerId && state.players.find((p) => p.id === state.winnerId)) ||
    state.players.find((p) => p.id === standings[0].id)!;

  return {
    winnerName: winner.name,
    winnerToken: winner.token,
    winnerColor: winner.color,
    winnerIsAI: winner.isAI,
    winnerNetWorth: calculateNetWorth(winner.id, state),
    winnerCash: winner.cash,
    winnerProperties: getPlayerProperties(winner.id, state).length,
    turnsPlayed: state.turnNumber,
    standings,
  };
}
