// Ekrany sterowane przez serwer.
// Telefon nie zna zasad gry: dostaje opis ekranu (PhoneScreen) i tylko go rysuje.
// Ekran gry (TV) dostaje opis HUD-u, panelu fazy i nakładek na mapę – też bez znajomości zasad.
import { z } from 'zod';
import { COLOR_IDS } from './constants.ts';

const color = z.enum(COLOR_IDS);

// ------------------------------------------------------------------ telefon

export const PhoneHeaderSchema = z.object({
  /** Nazwa fazy, np. „DZIEŃ”. */
  title: z.string(),
  /** Druga linia, np. „dzień 2/4 · niesiesz: węgiel · worek 3”. */
  info: z.string(),
  /** Pozostały czas fazy w ms (null = bez limitu). Telefon odlicza lokalnie. */
  remainingMs: z.number().nullable(),
  /** Gra w pauzie: telefon zatrzymuje odliczanie. */
  paused: z.boolean().default(false),
  nick: z.string(),
  color,
});
export type PhoneHeader = z.infer<typeof PhoneHeaderSchema>;

export const DpadScreenSchema = z.object({
  kind: z.literal('dpad'),
  /** Podpis przycisku AKCJA (null = przycisk wyszarzony z napisem „AKCJA”). */
  label: z.string().nullable(),
  /** Czy AKCJA coś teraz zrobi (false = przycisk przygaszony). */
  actionEnabled: z.boolean(),
  hint: z.string(),
});

export const ChoiceOptionSchema = z.object({
  id: z.string().max(40),
  label: z.string(),
  color: color.optional(),
});
export const ChoiceScreenSchema = z.object({
  kind: z.literal('choice'),
  title: z.string(),
  text: z.string(),
  options: z.array(ChoiceOptionSchema).max(12),
  selected: z.string().nullable(),
  layout: z.enum(['list', 'row']),
});

export const CardScreenSchema = z.object({
  kind: z.literal('card'),
  title: z.string(),
  text: z.string(),
});

export const MinigameScreenSchema = z.object({
  kind: z.literal('minigame'),
  /** Id minigierki z rejestru klienta (src/client/phone/minigames/index.ts). */
  game: z.string(),
  level: z.number().int().min(0),
  seed: z.number().int(),
  /** Id podejścia: telefon odsyła je w minigame_done, serwer sprawdza zgodność. */
  attempt: z.string(),
});

export const ScreenBodySchema = z.discriminatedUnion('kind', [
  DpadScreenSchema,
  ChoiceScreenSchema,
  CardScreenSchema,
  MinigameScreenSchema,
]);
export type ScreenBody = z.infer<typeof ScreenBodySchema>;
export type DpadScreen = z.infer<typeof DpadScreenSchema>;
export type ChoiceScreen = z.infer<typeof ChoiceScreenSchema>;
export type ChoiceOption = z.infer<typeof ChoiceOptionSchema>;
export type CardScreen = z.infer<typeof CardScreenSchema>;
export type MinigameScreen = z.infer<typeof MinigameScreenSchema>;

export const PhoneScreenSchema = z.object({ header: PhoneHeaderSchema, body: ScreenBodySchema });
export type PhoneScreen = z.infer<typeof PhoneScreenSchema>;

// ------------------------------------------------------------------ ekran gry (TV)

/** Pasek na HUD-zie, np. cel dnia z kreskami PLAN i ULEPSZENIE albo ciepło. */
export const HudMeterSchema = z.object({
  label: z.string(),
  value: z.number(),
  max: z.number().positive(),
  /** Tekst po prawej, np. „12/15”. */
  text: z.string(),
  /** Kreski na pasku (np. norma = 12, ponad normę = 15). `reached` = stos doszedł do niej dziś (TV gra fanfarę przy zmianie). */
  marks: z.array(z.object({ at: z.number(), label: z.string(), reached: z.boolean().optional() })).default([]),
  tone: z.enum(['good', 'warm', 'cold', 'neutral']).default('neutral'),
});
export type HudMeter = z.infer<typeof HudMeterSchema>;

export const HudSchema = z.object({
  /** Druga linia pod nazwą fazy, np. „[[pogoda_mroz]] mróz” (tokeny ikon: src/shared/icons.ts); pusta = brak. */
  subtitle: z.string(),
  /** Postęp partii obok nazwy fazy, np. „1/4” (dzień z dni); brak = sama nazwa. */
  progress: z.string().optional(),
  meters: z.array(HudMeterSchema).max(4),
});
export type Hud = z.infer<typeof HudSchema>;

/** Panel na środku ekranu (lobby, wieczór, wyniki…). Opisuje go faza po stronie serwera. */
export const PanelSchema = z.object({
  title: z.string(),
  lines: z.array(z.string()),
  rows: z.array(z.object({ label: z.string(), value: z.string(), color: color.optional() })).default([]),
  footer: z.string().default(''),
});
export type Panel = z.infer<typeof PanelSchema>;

/** Nakładka na obiekt mapy: pasek (np. ciepło), plakietka (np. „ZAMARZNIĘTA”), inny sprite (np. ulepszony budynek). */
export const ObjectOverlaySchema = z.object({
  id: z.string(),
  sprite: z.string().optional(),
  badge: z.string().optional(),
  bar: z.object({ value: z.number(), max: z.number().positive(), color: z.string() }).optional(),
  /** Liczba rzeczy obok obiektu (np. kupka prezentów przy pakowalni). */
  pile: z.object({ sprite: z.string(), count: z.number().int().min(0) }).optional(),
  hidden: z.boolean().optional(),
});
export type ObjectOverlay = z.infer<typeof ObjectOverlaySchema>;

/** Komunikat „radia” na TV (np. „Zaspa na drodze do stosu!”). */
export const ToastSchema = z.object({ id: z.number().int(), text: z.string(), tone: z.enum(['info', 'warn', 'good']) });
export type Toast = z.infer<typeof ToastSchema>;
