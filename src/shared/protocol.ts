// Protokół WebSocket (/ws): wszystkie wiadomości jako schematy zod.
// Serwer waliduje KAŻDĄ wiadomość od klienta (parseClientMessage); klienci walidują wiadomości od serwera.
// Nowa wiadomość = schemat tutaj + obsługa w server/hub.ts + wpis w docs/protocol.md.
import { z } from 'zod';
import { COLOR_IDS, DIR_NAMES, LOG_LEVELS, NICK_MAX, ROLES, TOKEN_RE } from './constants.ts';
import { HudSchema, ObjectOverlaySchema, PanelSchema, PhoneScreenSchema, ToastSchema } from './screens.ts';
import { MapDataSchema } from './map.ts';

const color = z.enum(COLOR_IDS);

// ================================================================== klient → serwer

export const HelloMsg = z.object({
  t: z.literal('hello'),
  role: z.enum(['player', 'host']),
  token: z.string().regex(TOKEN_RE).optional(),
  key: z.string().max(64).optional(),
  ua: z.string().max(300).default(''),
});
export const ProfileMsg = z.object({
  t: z.literal('profile'),
  nick: z.string().max(NICK_MAX * 3),
  color,
  role: z.enum(ROLES).default('elf'),
});
export const MoveMsg = z.object({ t: z.literal('move'), dir: z.enum(DIR_NAMES) });
/** Joystick (ruch ciągły): wychylenie w osiach mapy (x = oś x pól, y = oś y), |v| ≤ 1; (0, 0) = puszczony. Ponawiany co ~100 ms. */
export const StickMsg = z.object({ t: z.literal('stick'), x: z.number().finite().min(-1).max(1), y: z.number().finite().min(-1).max(1) });
export const ActionMsg = z.object({ t: z.literal('action') });
export const ChooseMsg = z.object({ t: z.literal('choose'), id: z.string().max(40) });
export const MinigameDoneMsg = z.object({ t: z.literal('minigame_done'), attempt: z.string().max(40) });
export const MinigameCancelMsg = z.object({ t: z.literal('minigame_cancel'), attempt: z.string().max(40) });
export const PongMsg = z.object({ t: z.literal('pong'), ts: z.number() });
export const LogMsg = z.object({ t: z.literal('log'), level: z.enum(LOG_LEVELS), msg: z.string().max(2000), data: z.unknown().optional() });
export const HOST_CMDS = ['next', 'pause', 'resume', 'kick_disconnected', 'reset', 'kick', 'random_map_on', 'random_map_off', 'add_bot', 'set'] as const;
/** Ustawienia partii zmieniane w poczekalni (sekcja USTAWIENIA w pasku bocznym TV): długość dnia w s, liczba dni. */
export const SETTING_IDS = ['daySec', 'days'] as const;
export type SettingId = (typeof SETTING_IDS)[number];
/**
 * `pid` tylko dla `kick` (wyrzucenie wybranego gracza z lobby). `random_map_on` / `_off` = pole „losowa mapa (test)” w poczekalni.
 * `add_bot` = przycisk „dodaj bota”. `set` + `setting` + `value` = ustawienie partii (wartość z `LobbyView.settings[].choices`).
 */
export const HostCmdMsg = z.object({
  t: z.literal('host_cmd'), cmd: z.enum(HOST_CMDS), pid: z.string().max(40).optional(),
  setting: z.enum(SETTING_IDS).optional(), value: z.number().int().optional(),
});
export const ShotMsg = z.object({ t: z.literal('shot'), data: z.string().max(6_000_000) });

export const ClientMessageSchema = z.discriminatedUnion('t', [
  HelloMsg, ProfileMsg, MoveMsg, StickMsg, ActionMsg, ChooseMsg, MinigameDoneMsg, MinigameCancelMsg, PongMsg, LogMsg, HostCmdMsg, ShotMsg,
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;
export type ClientMessageType = ClientMessage['t'];
/** Wiadomości, które wolno wysłać telefonowi (reszta tylko ekranowi gry). */
export const PLAYER_MESSAGE_TYPES: ReadonlySet<ClientMessageType> = new Set(['hello', 'profile', 'move', 'stick', 'action', 'choose', 'minigame_done', 'minigame_cancel', 'pong', 'log']);

// ================================================================== serwer → telefon

export const ColorInfoSchema = z.object({ id: color, name: z.string(), hex: z.string() });

export const PhoneServerMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('lobby'), colors: z.array(ColorInfoSchema), taken: z.array(color), elves: z.number().int(), maxElves: z.number().int(), phase: z.string(), canJoinAsElf: z.boolean() }),
  z.object({ t: z.literal('joined'), nick: z.string(), color, role: z.enum(ROLES) }),
  z.object({ t: z.literal('screen'), screen: PhoneScreenSchema }),
  z.object({ t: z.literal('bump'), reason: z.string() }),
  z.object({ t: z.literal('buzz'), ms: z.number().int().min(0).max(1000) }),
  z.object({ t: z.literal('error'), code: z.string(), msg: z.string() }),
  z.object({ t: z.literal('full'), maxElves: z.number().int() }),
  z.object({ t: z.literal('reset') }),
  z.object({ t: z.literal('ping'), ts: z.number(), rtt: z.number().nullable() }),
]);
export type PhoneServerMessage = z.infer<typeof PhoneServerMessageSchema>;

// ================================================================== serwer → ekran gry (TV)

export const PlayerViewSchema = z.object({
  id: z.string(),
  nick: z.string(),
  color,
  role: z.enum(ROLES),
  slot: z.number().int().nullable(),
  x: z.number().int(),
  y: z.number().int(),
  /** Pozycja ciągła w polach, w tym samym układzie co x/y (liczba całkowita = środek pola): elf w ruchu ma ułamki.
   *  Opcjonalne (addytywne): brak = środek pola x/y (podglądy sceny, starsze nagrania). */
  fx: z.number().optional(),
  fy: z.number().optional(),
  facing: z.enum(DIR_NAMES),
  connected: z.boolean(),
  isBot: z.boolean(),
  rtt: z.number().nullable(),
  /** Nazwa sprite'a rzeczy nad głową (np. „item.coal”) albo null. */
  carrySprite: z.string().nullable(),
  /** Mała ikonka nad głową: token ikony (np. „[[kilof]]” w trakcie minigierki, src/shared/icons.ts). */
  badge: z.string().nullable(),
  /** Pasek postępu nad głową (0..1) albo null. */
  progress: z.number().min(0).max(1).nullable(),
  lastActionAt: z.number(),
  lastBumpAt: z.number(),
});
export type PlayerView = z.infer<typeof PlayerViewSchema>;

export const PhaseViewSchema = z.object({ id: z.string(), title: z.string(), remainingMs: z.number().nullable(), paused: z.boolean() });
export type PhaseView = z.infer<typeof PhaseViewSchema>;

export const NetStatsSchema = z.object({
  conns: z.number().int(), msgsIn: z.number().int(), msgsOut: z.number().int(), badMsgs: z.number().int(),
  tooFast: z.number().int(), tickMsMax: z.number(), uptimeS: z.number().int(),
});

/** Osoba z Ludu (widz) na liście w pasku bocznym TV. */
export const LudViewSchema = z.object({ id: z.string(), nick: z.string(), connected: z.boolean() });
export type LudView = z.infer<typeof LudViewSchema>;

/** Poczekalnia na TV: ile miejsc dla elfów i czy prowadzący może już zacząć (Enter). */
/** `randomMap`: pole „losowa mapa (test)” – zaznaczone / nie; `null` = serwer bez generatora map (pole ukryte). */
/** `settings`: ustawienia partii z podpisami i dozwolonymi wartościami (TV rysuje je jako przyciski, wybór = host_cmd `set`). */
export const MatchSettingSchema = z.object({
  id: z.enum(SETTING_IDS), label: z.string(), value: z.number().int(),
  choices: z.array(z.object({ value: z.number().int(), label: z.string() })),
});
export type MatchSetting = z.infer<typeof MatchSettingSchema>;
export const LobbyViewSchema = z.object({
  maxElves: z.number().int(), canStart: z.boolean(), startHint: z.string(), randomMap: z.boolean().nullable(),
  settings: z.array(MatchSettingSchema).default([]),
});
export type LobbyView = z.infer<typeof LobbyViewSchema>;

export const HostStateSchema = z.object({
  phase: PhaseViewSchema,
  hud: HudSchema,
  panel: PanelSchema.nullable(),
  players: z.array(PlayerViewSchema),
  spectators: z.number().int(),
  /** Lud z imionami (addytywne: brak = tylko liczba `spectators`). */
  lud: z.array(LudViewSchema).optional(),
  /** Poczekalnia: wolne miejsca i start. null / brak = inna faza. */
  lobby: LobbyViewSchema.nullable().optional(),
  overlays: z.array(ObjectOverlaySchema),
  /** Pola zablokowane dodatkowo w trakcie gry (np. zaspy, pęknięty lód): [x, y, sprite]. */
  dynamicTiles: z.array(z.tuple([z.number().int(), z.number().int(), z.string()])),
  toasts: z.array(ToastSchema),
  /** Efekt pogody na całym ekranie (renderer rysuje go po swojemu): frost = mróz, blizzard = zamieć, thaw = odwilż. */
  weatherFx: z.enum(['none', 'snow', 'frost', 'blizzard', 'thaw']),
  stats: NetStatsSchema,
});
export type HostState = z.infer<typeof HostStateSchema>;

export const QrInfoSchema = z.object({ url: z.string(), svg: z.string(), lanUrl: z.string(), tunnel: z.enum(['off', 'starting', 'online', 'error']) });
export type QrInfo = z.infer<typeof QrInfoSchema>;

export const ProblemSchema = z.object({ ts: z.string(), level: z.enum(LOG_LEVELS), src: z.string(), msg: z.string() });
export type Problem = z.infer<typeof ProblemSchema>;

export const HostServerMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('world'), map: MapDataSchema, maxElves: z.number().int(), seed: z.number().int() }),
  z.object({ t: z.literal('state'), state: HostStateSchema }),
  z.object({ t: z.literal('qr'), qr: QrInfoSchema }),
  z.object({ t: z.literal('problems'), list: z.array(ProblemSchema) }),
  z.object({ t: z.literal('problem'), entry: ProblemSchema }),
  z.object({ t: z.literal('snap') }),
  z.object({ t: z.literal('error'), code: z.string(), msg: z.string() }),
  z.object({ t: z.literal('ping'), ts: z.number(), rtt: z.number().nullable() }),
]);
export type HostServerMessage = z.infer<typeof HostServerMessageSchema>;

// ================================================================== panel /admin (HTTP POST /admin/cmd)

export const AdminCmdSchema = z.discriminatedUnion('cmd', [
  z.object({ cmd: z.literal('start') }),
  z.object({ cmd: z.literal('skip') }),
  z.object({ cmd: z.literal('pause') }),
  z.object({ cmd: z.literal('resume') }),
  z.object({ cmd: z.literal('lobby') }),
  z.object({ cmd: z.literal('reset') }),
  z.object({ cmd: z.literal('kick_disconnected') }),
  z.object({ cmd: z.literal('kick'), pid: z.string().max(40) }),
  z.object({ cmd: z.literal('add_bot') }),
  z.object({ cmd: z.literal('remove_bots') }),
  z.object({ cmd: z.literal('new_map'), seed: z.number().int().optional() }),
  z.object({ cmd: z.literal('random_map'), on: z.boolean() }),
  z.object({ cmd: z.literal('set'), setting: z.enum(SETTING_IDS), value: z.number().int() }),
  z.object({ cmd: z.literal('teleport'), pid: z.string(), x: z.number().int(), y: z.number().int() }),
  z.object({ cmd: z.literal('score'), pid: z.string(), delta: z.number().int().min(-100).max(100) }),
  z.object({ cmd: z.literal('speed'), value: z.number().min(0.25).max(20) }),
]);
export type AdminCmd = z.infer<typeof AdminCmdSchema>;
export const CmdResultSchema = z.union([z.object({ ok: z.literal(true) }), z.object({ ok: z.literal(false), error: z.string() })]);
export type CmdResult = z.infer<typeof CmdResultSchema>;

/** GET /admin/state (panel admina). */
export const AdminPlayerSchema = z.object({
  id: z.string(), nick: z.string(), color, role: z.enum(ROLES), slot: z.number().int().nullable(), x: z.number().int(), y: z.number().int(),
  carry: z.string().nullable(), score: z.number(), connected: z.boolean(), isBot: z.boolean(), rtt: z.number().nullable(),
  minigame: z.string().nullable(), idleS: z.number().int(), stats: z.record(z.string(), z.number()), vars: z.unknown(),
});
export const AdminStateSchema = z.object({
  game: z.object({
    matchId: z.string().nullable(), seed: z.number(), speed: z.number(), paused: z.boolean(), round: z.number().int(),
    phase: PhaseViewSchema, vars: z.unknown(), players: z.array(AdminPlayerSchema),
  }),
  net: z.object({ conns: z.number().int(), hosts: z.number().int(), stats: NetStatsSchema, qr: QrInfoSchema.nullable() }),
  recent: z.array(z.looseObject({ ms: z.number(), type: z.string(), round: z.number(), phase: z.string() })),
  problems: z.array(ProblemSchema),
  matchFile: z.string().nullable(), logFile: z.string(), hostKey: z.string(),
});
export type AdminState = z.infer<typeof AdminStateSchema>;

/** Walidacja wiadomości od klienta: zwraca wiadomość albo opis błędu (do logów). */
export function parseClientMessage(raw: unknown): { ok: true; msg: ClientMessage } | { ok: false; error: string } {
  const r = ClientMessageSchema.safeParse(raw);
  if (r.success) return { ok: true, msg: r.data };
  return { ok: false, error: r.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ') };
}
