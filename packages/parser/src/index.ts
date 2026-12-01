/**
 * @sirenless/parser — quick-add parser ("কাল ৩টায় ABC Dental audit", "tomorrow 3pm physics 2h").
 * Deterministic first (chrono-node + Bangla/Banglish rules); AI fallback only via ai-gateway.
 * Implemented in Phase 5. This file defines the contract.
 */

export interface QuickAddResult {
  title: string;
  date?: string; // YYYY-MM-DD
  start?: string; // HH:MM
  estimateMinutes?: number;
  /** 0..1 — below threshold the UI asks the AI fallback or the user */
  confidence: number;
}

export const QUICK_ADD_CONFIDENCE_THRESHOLD = 0.7;
