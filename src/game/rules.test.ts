import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_SPACES,
  GO_SALARY,
  JAIL_BAIL,
  JAIL_POSITION,
  STARTING_CASH,
} from './boardData';
import {
  acceptTrade,
  applyDiceRoll,
  buildHouse,
  buyProperty,
  calculateNetWorth,
  calculateRent,
  canBuildHouse,
  createInitialGameState,
  decideAIAction,
  declareBankruptcy,
  endTurn,
  mortgageProperty,
  passAuction,
  payJailBail,
  placeAuctionBid,
  proposeTrade,
  resolvePendingCard,
  resolveTurnTimeout,
  sellHouse,
  startAuction,
  unmortgageProperty,
} from './rules';
import { PlayerSetupConfig } from './types';

const DEFAULT_PLAYERS: PlayerSetupConfig[] = [
  { name: 'Wanjiku', token: 'matatu', color: '#C96A29', isAI: false },
  { name: 'Otieno', token: 'shield', color: '#B3322F', isAI: true },
];

test('initial game state sets starting cash and 28 ownable spaces', () => {
  const state = createInitialGameState(DEFAULT_PLAYERS, () => 0.1);
  assert.equal(state.players.length, 2);
  assert.equal(state.players[0].cash, STARTING_CASH);
  assert.equal(state.players[1].cash, STARTING_CASH);
  assert.equal(Object.keys(state.properties).length, 28);
  assert.equal(state.phase, 'roll');
});

test('rolling onto unowned property triggers buy decision and deducts cash', () => {
  const state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  const rolled = applyDiceRoll(state, [1, 2]); // 3 -> Kibera
  assert.equal(rolled.players[0].position, 3);
  assert.equal(rolled.pendingDecision?.type, 'buy');

  const bought = buyProperty(rolled);
  assert.equal(bought.properties[3].ownerId, 'p1');
  assert.equal(bought.players[0].cash, STARTING_CASH - (BOARD_SPACES[3].price ?? 0));
  assert.equal(bought.pendingDecision, null);
  assert.equal(bought.phase, 'endTurn');
});

test('passing GO awards KSh 20,000 salary', () => {
  let state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  state.players[0].position = 38;
  state = applyDiceRoll(state, [2, 3]); // 38 + 5 = 43 -> 3 (Kibera)
  assert.equal(state.players[0].position, 3);
  assert.equal(state.players[0].cash, STARTING_CASH + GO_SALARY);
});

test('rent doubles on full colour set and scales with houses and hotels', () => {
  const state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  state.properties[1].ownerId = 'p1'; // Gikomba
  assert.equal(calculateRent(BOARD_SPACES[1], state, 7), 200);

  state.properties[3].ownerId = 'p1'; // Kibera -> full brown set
  assert.equal(calculateRent(BOARD_SPACES[1], state, 7), 400);

  const built1 = buildHouse(state, 'p1', 1);
  assert.equal(built1.properties[1].houses, 1);
  assert.equal(calculateRent(BOARD_SPACES[1], built1, 7), 1000);

  // Even-building rule blocks building second house on Gikomba before Kibera has one
  assert.equal(canBuildHouse('p1', 1, built1).allowed, false);
  assert.equal(canBuildHouse('p1', 3, built1).allowed, true);
});

test('transit and utility rent scale accurately', () => {
  const state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  state.properties[5].ownerId = 'p1'; // SGR
  assert.equal(calculateRent(BOARD_SPACES[5], state, 8), 2500);
  state.properties[15].ownerId = 'p1'; // Msa SGR
  assert.equal(calculateRent(BOARD_SPACES[5], state, 8), 5000);
  state.properties[25].ownerId = 'p1'; // JKIA
  state.properties[35].ownerId = 'p1'; // Expressway
  assert.equal(calculateRent(BOARD_SPACES[5], state, 8), 20000);

  state.properties[12].ownerId = 'p2'; // Kenya Power
  assert.equal(calculateRent(BOARD_SPACES[12], state, 10), 4000);
  state.properties[28].ownerId = 'p2'; // Nairobi Water
  assert.equal(calculateRent(BOARD_SPACES[12], state, 10), 10000);
});

test('mortgage, unmortgage, and sell house math work correctly', () => {
  let state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  state.properties[1].ownerId = 'p1';
  state.properties[3].ownerId = 'p1';
  state = buildHouse(state, 'p1', 1);
  const cashAfterBuild = state.players[0].cash;

  // Cannot mortgage while group has buildings
  const blocked = mortgageProperty(state, 'p1', 3);
  assert.equal(blocked.properties[3].mortgaged, false);

  state = sellHouse(state, 'p1', 1);
  assert.equal(state.players[0].cash, cashAfterBuild + 2500);

  state = mortgageProperty(state, 'p1', 1);
  assert.equal(state.properties[1].mortgaged, true);
  assert.equal(state.players[0].cash, cashAfterBuild + 2500 + 3000);

  state = unmortgageProperty(state, 'p1', 1);
  assert.equal(state.properties[1].mortgaged, false);
  assert.equal(state.players[0].cash, cashAfterBuild + 2500 + 3000 - 3300);
});

test('three doubles sends player to Kamiti Jail and bail frees them', () => {
  let state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  state = applyDiceRoll(state, [2, 2]);
  state = buyProperty(state); // KRA Tax at 4 doesn't trigger buy, doubles?
  // 0+4 = 4 (KRA Tax) -> no buy, stays phase roll because doubles
  assert.equal(state.players[0].doublesCount, 1);
  assert.equal(state.phase, 'roll');

  state = applyDiceRoll(state, [1, 1]); // 4+2=6 (Thika Road)
  state = buyProperty(state);
  assert.equal(state.players[0].doublesCount, 2);
  assert.equal(state.phase, 'roll');

  state = applyDiceRoll(state, [3, 3]); // 3rd double -> Jail
  assert.equal(state.players[0].inJail, true);
  assert.equal(state.players[0].position, JAIL_POSITION);

  const cashBeforeBail = state.players[0].cash;
  state = payJailBail(state, 'p1');
  assert.equal(state.players[0].inJail, false);
  assert.equal(state.players[0].cash, cashBeforeBail - JAIL_BAIL);
});

test('auction awards property to highest remaining bidder', () => {
  let state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  state = applyDiceRoll(state, [1, 2]); // Kibera (6000)
  state = startAuction(state);
  assert.equal(state.pendingDecision?.type, 'auction');

  state = placeAuctionBid(state, 'p1', 2000);
  state = placeAuctionBid(state, 'p2', 3500);
  state = passAuction(state, 'p1');
  assert.equal(state.properties[3].ownerId, 'p2');
  assert.equal(state.players[1].cash, STARTING_CASH - 3500);
  assert.equal(state.pendingDecision, null);
});

test('trade transfers cash and properties atomically', () => {
  let state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  state.properties[1].ownerId = 'p1';
  state.properties[39].ownerId = 'p2';
  state = proposeTrade(state, {
    id: 't1',
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerCash: 10000,
    requestCash: 0,
    offerProperties: [1],
    requestProperties: [39],
  });
  state = acceptTrade(state);
  assert.equal(state.properties[1].ownerId, 'p2');
  assert.equal(state.properties[39].ownerId, 'p1');
  assert.equal(state.players[0].cash, STARTING_CASH - 10000);
  assert.equal(state.players[1].cash, STARTING_CASH + 10000);
});

test('resolving a collect card awards cash and clears pending decision', () => {
  let state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  state.pendingDecision = {
    type: 'card',
    playerId: 'p1',
    card: {
      id: 'test_collect',
      deck: 'harambee',
      title: 'Chama Bonus',
      text: 'Collect KSh 10,000.',
      effect: 'collect',
      amount: 10000,
    },
  };
  state.phase = 'action';
  state = resolvePendingCard(state);
  assert.equal(state.pendingDecision, null);
  assert.equal(state.players[0].cash, STARTING_CASH + 10000);
  assert.equal(state.phase, 'endTurn');
});

test('bankruptcy ends game with last surviving player winning', () => {
  let state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  state.properties[39].ownerId = 'p2';
  state = declareBankruptcy(state, 'p2', 'p1');
  assert.equal(state.phase, 'gameover');
  assert.equal(state.winnerId, 'p1');
  assert.equal(state.properties[39].ownerId, 'p1');
  assert.ok(calculateNetWorth('p1', state) > STARTING_CASH);
});

test('AI bot buys affordable property and ends turn cleanly', () => {
  let state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  state = endTurn(state);
  assert.equal(state.currentPlayerIndex, 1);
  assert.deepEqual(decideAIAction(state), { type: 'roll' });

  state = applyDiceRoll(state, [1, 2]); // Kibera
  assert.deepEqual(decideAIAction(state), { type: 'buy' });

  state = buyProperty(state);
  assert.deepEqual(decideAIAction(state), { type: 'endTurn' });
});

test('cannot build, sell, mortgage, redeem, or trade when it is not your turn', () => {
  let state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  // Give p1 a full brown set + 1 house, and give p2 a full lightblue set + 1 mortgaged property
  state.properties[1].ownerId = 'p1';
  state.properties[3].ownerId = 'p1';
  state.properties[1].houses = 1;
  state.properties[6].ownerId = 'p2';
  state.properties[8].ownerId = 'p2';
  state.properties[9].ownerId = 'p2';
  state.properties[9].mortgaged = true;
  state.properties[6].houses = 1;

  // Currently p1's turn -> p2 MUST be blocked from build/sell/mortgage/redeem/trade
  assert.equal(canBuildHouse('p2', 8, state).allowed, false);
  const p2Build = buildHouse(state, 'p2', 8);
  assert.equal(p2Build.properties[8].houses, 0);

  const p2Sell = sellHouse(state, 'p2', 6);
  assert.equal(p2Sell.properties[6].houses, 1);

  const p2Mort = mortgageProperty(state, 'p2', 8);
  assert.equal(p2Mort.properties[8].mortgaged, false);

  const p2Redeem = unmortgageProperty(state, 'p2', 9);
  assert.equal(p2Redeem.properties[9].mortgaged, true);

  const p2Trade = proposeTrade(state, {
    id: 'bad_trade',
    fromPlayerId: 'p2',
    toPlayerId: 'p1',
    offerCash: 1000,
    requestCash: 0,
    offerProperties: [],
    requestProperties: [],
  });
  assert.equal(p2Trade.pendingDecision, null);

  // Switch to p2's turn -> p2 allowed, p1 blocked
  state = endTurn(state);
  assert.equal(canBuildHouse('p2', 8, state).allowed, false); // blocked by mortgaged property in group
  assert.equal(unmortgageProperty(state, 'p2', 9).properties[9].mortgaged, false);
  assert.equal(sellHouse(state, 'p2', 6).properties[6].houses, 0);
  assert.equal(canBuildHouse('p1', 3, state).allowed, false);
  assert.equal(mortgageProperty(state, 'p1', 1).properties[1].mortgaged, false);
});

test('resolveTurnTimeout advances turn on roll, buy, and trade decisions', () => {
  let state = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);

  // Timeout during roll skips to p2
  const afterRollTimeout = resolveTurnTimeout(state);
  assert.equal(afterRollTimeout.currentPlayerIndex, 1);
  assert.equal(afterRollTimeout.phase, 'roll');

  // Timeout during buy decision skips property and ends turn
  state = applyDiceRoll(state, [1, 2]); // p1 lands on Kibera (buy decision)
  assert.equal(state.pendingDecision?.type, 'buy');
  const afterBuyTimeout = resolveTurnTimeout(state);
  assert.equal(afterBuyTimeout.pendingDecision, null);
  assert.equal(afterBuyTimeout.properties[3].ownerId, null);
  assert.equal(afterBuyTimeout.currentPlayerIndex, 1);

  // Timeout during trade rejects trade without forfeiting proposer's turn
  let tradeState = createInitialGameState(DEFAULT_PLAYERS, () => 0.2);
  tradeState = proposeTrade(tradeState, {
    id: 'tr_timeout',
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerCash: 1000,
    requestCash: 0,
    offerProperties: [],
    requestProperties: [],
  });
  assert.equal(tradeState.pendingDecision?.type, 'trade');
  const afterTradeTimeout = resolveTurnTimeout(tradeState);
  assert.equal(afterTradeTimeout.pendingDecision, null);
  assert.equal(afterTradeTimeout.currentPlayerIndex, 0);
});
