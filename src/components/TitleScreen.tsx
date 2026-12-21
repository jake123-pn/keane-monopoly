import { useState } from 'react';
import { Copy, Check, Mic, MicOff, Users } from 'lucide-react';
import { formatKSh, TOKEN_OPTIONS } from '../game/boardData';
import { RoomMember } from '../game/multiplayerTypes';
import { PlayerSetupConfig, TokenId } from '../game/types';
import { TitleEmblem, TokenIcon } from './Icons';

interface TitleScreenProps {
  hasSavedGame: boolean;
  bestNetWorth: number;
  initialRoomCode?: string;
  onlineRoom: {
    code: string;
    hostPeerId: string;
    myPeerId: string;
    members: RoomMember[];
    error: string | null;
    connecting: boolean;
  } | null;
  micOn: boolean;
  micError: string | null;
  onStartLocal: (players: PlayerSetupConfig[]) => void;
  onResume: () => void;
  onCreateRoom: (name: string, token: TokenId, color: string) => void;
  onJoinRoom: (code: string, name: string, token: TokenId, color: string) => void;
  onLeaveRoom: () => void;
  onStartOnlineGame: () => void;
  onToggleMic: () => void;
}

const DEFAULT_NAMES = ['Keane', 'Alfred', 'Wanjiku', 'Otieno'];

export function TitleScreen({
  hasSavedGame,
  bestNetWorth,
  initialRoomCode = '',
  onlineRoom,
  micOn,
  micError,
  onStartLocal,
  onResume,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartOnlineGame,
  onToggleMic,
}: TitleScreenProps) {
  const [mode, setMode] = useState<'ai' | 'local' | 'online'>(
    initialRoomCode ? 'online' : 'ai'
  );
  const [playerCount, setPlayerCount] = useState<number>(2);
  const [joinCode, setJoinCode] = useState<string>(initialRoomCode.toUpperCase());
  const [copied, setCopied] = useState(false);

  const [slots, setSlots] = useState<PlayerSetupConfig[]>([
    { name: DEFAULT_NAMES[0], token: TOKEN_OPTIONS[0].id, color: '#DC2626', isAI: false },
    { name: DEFAULT_NAMES[1], token: TOKEN_OPTIONS[1].id, color: '#2563EB', isAI: true },
    { name: DEFAULT_NAMES[2], token: TOKEN_OPTIONS[2].id, color: '#16A34A', isAI: true },
    { name: DEFAULT_NAMES[3], token: TOKEN_OPTIONS[3].id, color: '#EA580C', isAI: true },
  ]);

  const handleNameChange = (idx: number, name: string) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, name } : s)));
  };

  const handleTokenCycle = (idx: number) => {
    setSlots((prev) => {
      const curPos = TOKEN_OPTIONS.findIndex((t) => t.id === prev[idx].token);
      const next = TOKEN_OPTIONS[(curPos + 1) % TOKEN_OPTIONS.length];
      return prev.map((s, i) => (i === idx ? { ...s, token: next.id } : s));
    });
  };

  const handleCopyInvite = () => {
    if (!onlineRoom) return;
    const url = `${window.location.origin}/?room=${onlineRoom.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const activeSlots = slots.slice(0, playerCount).map((s, i) => ({
    ...s,
    name: s.name.trim() || DEFAULT_NAMES[i],
    isAI: mode === 'ai' ? i > 0 : false,
  }));

  const me = slots[0];
  const isHost = onlineRoom && onlineRoom.hostPeerId === onlineRoom.myPeerId;

  return (
    <main className="phone-backdrop min-h-[100dvh] w-full flex items-center justify-center sm:py-3 sm:px-3">
      <div className="phone-shell ocean-table-bg flex flex-col px-4 py-4 overflow-y-auto">
        <div className="w-full my-auto rounded-2xl bg-[#083B5E]/90 border-2 border-sky-300/35 p-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] text-white">
          <div className="flex flex-col items-center text-center">
            <TitleEmblem />
            <p className="mt-1 text-xs sm:text-sm text-sky-100/90">
              Kenyan Business Board Game · Play solo, locally, or online with live voice chat.
            </p>
          </div>

        {/* Mode Tabs */}
        {!onlineRoom && (
          <div className="mt-5 grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#052942] border border-sky-300/20">
            {([
              ['ai', 'vs AI'],
              ['local', 'Pass & Play'],
              ['online', 'Online + Mic'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`py-2 px-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === id
                    ? 'bg-[#FDE047] text-[#08334E] shadow'
                    : 'text-sky-100 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Offline / Local Setup */}
        {mode !== 'online' && !onlineRoom && (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-100/80">Players</span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#052942]">
                {[2, 3, 4].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setPlayerCount(num)}
                    className={`px-3 py-1 rounded text-xs font-bold tabular-nums cursor-pointer ${
                      playerCount === num
                        ? 'bg-white text-[#08334E]'
                        : 'text-sky-100 hover:text-white'
                    }`}
                  >
                    {num}P
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {slots.slice(0, playerCount).map((slot, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white/10 border border-white/15"
                >
                  <button
                    type="button"
                    onClick={() => handleTokenCycle(idx)}
                    aria-label={`Change token for player ${idx + 1}`}
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 border-2 border-white shadow cursor-pointer"
                    style={{ backgroundColor: slot.color }}
                  >
                    <TokenIcon token={slot.token as TokenId} color="#FFFFFF" className="w-5 h-5" />
                  </button>
                  <input
                    type="text"
                    maxLength={16}
                    value={slot.name}
                    onChange={(e) => handleNameChange(idx, e.target.value)}
                    placeholder={DEFAULT_NAMES[idx]}
                    aria-label={`Player ${idx + 1} name`}
                    className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-white placeholder-white/40 focus:outline-none border-b border-transparent focus:border-[#FDE047]"
                  />
                  <span className="text-xs font-semibold text-sky-200">
                    {mode === 'ai' && idx > 0 ? 'AI' : 'Human'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                data-start="true"
                onClick={() => onStartLocal(activeSlots)}
                className="btn-gloss-green btn-gloss-active w-full py-3 rounded-xl text-white font-black text-base tracking-wide uppercase cursor-pointer"
              >
                Start Game
              </button>
              {hasSavedGame && (
                <button
                  type="button"
                  onClick={onResume}
                  className="btn-gloss-blue btn-gloss-active w-full py-2.5 rounded-xl text-white font-bold text-sm cursor-pointer"
                >
                  Resume Saved Game
                </button>
              )}
            </div>
          </div>
        )}

        {/* Online Friends + Live Mic Entry */}
        {mode === 'online' && !onlineRoom && (
          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/10 border border-white/15">
              <button
                type="button"
                onClick={() => handleTokenCycle(0)}
                aria-label="Change your token"
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2 border-white shadow cursor-pointer"
                style={{ backgroundColor: me.color }}
              >
                <TokenIcon token={me.token} color="#FFFFFF" className="w-5 h-5" />
              </button>
              <input
                type="text"
                maxLength={16}
                value={me.name}
                onChange={(e) => handleNameChange(0, e.target.value)}
                placeholder="Your name"
                aria-label="Your name"
                className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-white placeholder-white/40 focus:outline-none border-b border-transparent focus:border-[#FDE047]"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                onCreateRoom(me.name.trim() || 'Host', me.token, me.color)
              }
              className="btn-gloss-green btn-gloss-active w-full py-3 rounded-xl text-white font-black text-sm tracking-wide uppercase cursor-pointer"
            >
              Create Online Room
            </button>

            <div className="pt-2 border-t border-white/15 space-y-2">
              <label htmlFor="room-code-input" className="text-xs font-semibold text-sky-100/80 block">
                Or join a friend’s room code
              </label>
              <div className="flex gap-2">
                <input
                  id="room-code-input"
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="E.g. NBI482"
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-lg bg-[#052942] border border-sky-300/35 text-sm font-bold tracking-widest uppercase text-white placeholder-white/35 focus:outline-none focus:border-[#FDE047]"
                />
                <button
                  type="button"
                  disabled={joinCode.trim().length < 4}
                  onClick={() =>
                    onJoinRoom(
                      joinCode.trim().toUpperCase(),
                      me.name.trim() || 'Player',
                      me.token,
                      '#2563EB'
                    )
                  }
                  className="btn-gloss-blue btn-gloss-active px-5 py-2.5 rounded-lg text-white font-black text-xs uppercase cursor-pointer disabled:opacity-45"
                >
                  Join
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Online Lobby (Waiting for Friends + Live Mic!) */}
        {onlineRoom && (
          <div className="mt-5 space-y-4">
            <div className="p-3.5 rounded-xl bg-[#052942] border border-sky-300/30 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-sky-200 uppercase tracking-wider">
                  Room Code
                </div>
                <div className="text-2xl font-black tracking-[0.2em] text-[#FDE047] tabular-nums">
                  {onlineRoom.code}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy Link'}
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-sky-100/80">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Users className="w-3.5 h-3.5" />
                  Players ({onlineRoom.members.length}/4)
                </span>
                <button
                  type="button"
                  onClick={onToggleMic}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    micOn
                      ? 'bg-emerald-500 text-white'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  {micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  {micOn ? 'Mic On' : 'Turn On Mic'}
                </button>
              </div>

              {onlineRoom.members.map((m) => (
                <div
                  key={m.peerId}
                  className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white/10 border border-white/15"
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center border-2 ${
                      m.speaking
                        ? 'border-emerald-300 animate-speak-pulse'
                        : 'border-white'
                    }`}
                    style={{ backgroundColor: m.color }}
                  >
                    <TokenIcon token={m.token} color="#FFFFFF" className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0 font-bold text-sm truncate">
                    {m.name}
                    {m.peerId === onlineRoom.hostPeerId && (
                      <span className="ml-1.5 text-[11px] font-semibold text-[#FDE047]">Host</span>
                    )}
                  </div>
                  <span className="text-xs text-sky-200 flex items-center gap-1">
                    {m.micOn ? (
                      <>
                        <Mic className="w-3.5 h-3.5 text-emerald-300" />
                        Live
                      </>
                    ) : (
                      <MicOff className="w-3.5 h-3.5 opacity-60" />
                    )}
                  </span>
                </div>
              ))}
            </div>

            {onlineRoom.error && (
              <div className="text-xs font-semibold text-amber-200 bg-red-900/50 border border-red-400/40 rounded-lg px-3 py-2">
                {onlineRoom.error}
              </div>
            )}
            {micError && (
              <div className="text-xs font-semibold text-amber-200 bg-amber-900/50 border border-amber-400/40 rounded-lg px-3 py-2">
                {micError}
              </div>
            )}

            <div className="flex flex-col gap-2">
              {isHost ? (
                <button
                  type="button"
                  data-start="true"
                  disabled={onlineRoom.members.length < 2}
                  onClick={onStartOnlineGame}
                  className="btn-gloss-green btn-gloss-active w-full py-3 rounded-xl text-white font-black text-sm uppercase cursor-pointer disabled:opacity-45"
                >
                  {onlineRoom.members.length < 2
                    ? 'Waiting for a friend to join…'
                    : 'Start Online Game'}
                </button>
              ) : (
                <div className="text-center text-xs font-semibold text-sky-100 py-2">
                  Connected! Waiting for host to start the game…
                </div>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className="w-full py-2 rounded-lg text-xs font-semibold text-sky-200 hover:bg-white/10 cursor-pointer"
              >
                Leave Room
              </button>
            </div>
          </div>
        )}

        {bestNetWorth > 0 && !onlineRoom && (
          <div className="mt-4 text-center text-xs text-sky-100/75 tabular-nums">
            Best Net Worth · {formatKSh(bestNetWorth)}
          </div>
        )}
        </div>
      </div>
    </main>
  );
}
