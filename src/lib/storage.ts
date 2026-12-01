export type SavedState = { favorites: string[]; recent: string[]; stacks: Record<string,string[]>; collections: Record<string,string[]>; profiles: Record<string,Record<string,string>> };
export const blankState = (): SavedState => ({ favorites: [], recent: [], stacks: {}, collections: {}, profiles: {} });
const key = 'funding-agency-prompt-vault:v1';
export function readState(): SavedState {
  try { const value = JSON.parse(localStorage.getItem(key) || 'null'); return value && typeof value === 'object' ? { ...blankState(), ...value } : blankState(); } catch { return blankState(); }
}
export function writeState(state: SavedState) { try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* storage can be disabled */ } }
export function clearState() { try { localStorage.removeItem(key); } catch { /* storage can be disabled */ } }
