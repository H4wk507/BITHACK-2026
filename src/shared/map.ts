// Format mapy: wspólny dla generatora, silnika gry i ekranu TV. Walidowany przy wczytaniu.
import { z } from 'zod';

/**
 * Podłoże: '.' śnieg, '=' droga, '_' lód jeziora (przechodni), '~' woda / przerębel (nieprzechodnia), '#' skała (nieprzechodnia).
 * Odwilż (docs/PROJEKT.md §7) zamienia pola '_' w przerębel w trakcie dnia przez g.blockTile(x, y, 'ground.przerebel').
 */
export const GROUND_CHARS = ['.', '=', '_', '~', '#'] as const;
export type GroundChar = (typeof GROUND_CHARS)[number];
export const BLOCKING_GROUND: ReadonlySet<string> = new Set(['~', '#']);

export const MapObjectSchema = z.object({
  /** Unikalne id obiektu na mapie (np. „kopalnia”, „dacza2”, „t5”). */
  id: z.string().min(1),
  /** Typ: stacja z rejestru (server/game/stations) albo dekoracja (np. „tree”). Też nazwa sprite'a. */
  type: z.string().min(1),
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1).max(4),
  h: z.number().int().min(1).max(4),
  /** Właściciel (numer miejsca gracza), np. dla daczy. */
  slot: z.number().int().min(0).max(7).optional(),
  /** Czy blokuje ruch (domyślnie tak). */
  blocking: z.boolean().default(true),
});
export type MapObject = z.infer<typeof MapObjectSchema>;

export const MapDataSchema = z
  .object({
    w: z.number().int().min(4).max(64),
    h: z.number().int().min(4).max(64),
    ground: z.array(z.string()),
    objects: z.array(MapObjectSchema),
    spawns: z.array(z.tuple([z.number().int(), z.number().int()])).min(1),
  })
  .superRefine((m, ctx) => {
    if (m.ground.length !== m.h) ctx.addIssue({ code: 'custom', message: `ground ma ${m.ground.length} wierszy, oczekiwano ${m.h}` });
    m.ground.forEach((row, y) => {
      if (row.length !== m.w) ctx.addIssue({ code: 'custom', message: `wiersz ${y} ma długość ${row.length}, oczekiwano ${m.w}` });
      for (const ch of row) if (!(GROUND_CHARS as readonly string[]).includes(ch)) ctx.addIssue({ code: 'custom', message: `nieznany znak podłoża „${ch}” w wierszu ${y}` });
    });
    const ids = new Set<string>();
    for (const o of m.objects) {
      if (ids.has(o.id)) ctx.addIssue({ code: 'custom', message: `zdublowane id obiektu: ${o.id}` });
      ids.add(o.id);
      if (o.x + o.w > m.w || o.y + o.h > m.h) ctx.addIssue({ code: 'custom', message: `obiekt ${o.id} wychodzi poza mapę` });
    }
    for (const [x, y] of m.spawns) if (x < 0 || y < 0 || x >= m.w || y >= m.h) ctx.addIssue({ code: 'custom', message: `punkt startu (${x},${y}) poza mapą` });
  });
export type MapData = z.infer<typeof MapDataSchema>;
