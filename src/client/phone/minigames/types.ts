// Kontrakt minigierki na telefonie. Minigierka rysuje się w `root`, a po sukcesie woła ctx.done().
// Serwer i tak sprawdza czas, odległość od stacji i fazę, więc minigierka nie musi się bronić przed oszustwem.

export interface MinigameContext {
  /** Poziom trudności (rośnie z dniem gry; ustawia stacja na serwerze). */
  level: number;
  /** Losowanie z seedem od serwera: ten sam seed = ten sam układ (powtarzalne błędy). */
  rng: () => number;
  /** Sukces: telefon wysyła minigame_done i wraca do krzyżaka. */
  done: () => void;
  /** Krótka wibracja (Android; iPhone ignoruje). */
  buzz: (ms: number | number[]) => void;
}

export interface MinigameDef {
  /** Id używane przez serwer w g.startMinigame(p, obj, '<id>', level). */
  readonly id: string;
  /** Napis nad minigierką, jedno słowo albo dwa (np. „PODŁĄCZ LAMPY”). */
  readonly title: string;
  /** Zbuduj minigierkę w root. Zwróć funkcję sprzątającą (timery, nasłuchiwacze). */
  mount(root: HTMLElement, ctx: MinigameContext): () => void;
}
