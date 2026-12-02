import type { VersionedAction } from './sessionTypes.ts';

export type RelationshipEffects = {
  closeness: number;
  trust: number;
  happiness: number;
  relationships: number;
  partnerSatisfaction: number;
  partnerConflict: number;
};

export type RelationshipInteractionOption = {
  id: string;
  label: string;
  description: string;
  cost: number;
  currency: 'RUB';
  deferred: boolean;
  effects: RelationshipEffects;
};

export type RelationshipInteractions = {
  version: number;
  personId: string;
  available: boolean;
  reason: string | null;
  options: RelationshipInteractionOption[];
};

export type RelationshipInteractionRequest = VersionedAction & { actionId: string };
