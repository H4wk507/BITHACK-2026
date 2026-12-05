// Rejestr faz. Nowa faza: import + wpis (kompilator pilnuje, żeby każde id z PHASE_IDS miało definicję).
import type { PhaseId } from '../ids.ts';
import type { PhaseDef } from '../types.ts';
import { koniec } from './koniec.ts';
import { lobby } from './lobby.ts';
import { runda } from './runda.ts';

export const PHASES: Readonly<Record<PhaseId, PhaseDef>> = { lobby, runda, koniec };
