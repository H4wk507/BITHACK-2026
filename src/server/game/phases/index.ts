// Rejestr faz. Nowa faza: import + wpis (kompilator pilnuje, żeby każde id z PHASE_IDS miało definicję).
import type { PhaseId } from '../ids.ts';
import type { PhaseDef } from '../types.ts';
import { dzien } from './dzien.ts';
import { koniec } from './koniec.ts';
import { lobby } from './lobby.ts';
import { runda } from './runda.ts';
import { werdykt } from './werdykt.ts';
import { wieczor } from './wieczor.ts';
import { wigilia } from './wigilia.ts';

export const PHASES: Readonly<Record<PhaseId, PhaseDef>> = { lobby, dzien, wieczor, werdykt, wigilia, runda, koniec };
