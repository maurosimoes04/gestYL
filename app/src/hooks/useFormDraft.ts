import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Rascunhos de formulários (vários por tipo), guardados em localStorage.
 * Chave `yl-draft:<tipo>` → array de DraftEntry.
 */
const PREFIX = 'yl-draft:';
const MAX_DRAFTS = 25;
const TTL = 7 * 24 * 60 * 60 * 1000; // 7 dias

export interface DraftEntry<T = Record<string, any>> {
  id: string;
  title: string;
  ts: number;
  data: Partial<T>;
}

const keyOf = (type: string) => PREFIX + type;

export function novoDraftId(): string {
  try { return crypto.randomUUID(); } catch { return `d_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`; }
}

function readRaw(type: string): DraftEntry[] {
  try {
    const raw = localStorage.getItem(keyOf(type));
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    const now = Date.now();
    return list.filter((d: any) => d && typeof d.id === 'string' && typeof d.ts === 'number' && now - d.ts <= TTL);
  } catch { return []; }
}

function writeRaw(type: string, list: DraftEntry[]) {
  try {
    const trimmed = [...list].sort((a, b) => b.ts - a.ts).slice(0, MAX_DRAFTS);
    localStorage.setItem(keyOf(type), JSON.stringify(trimmed));
  } catch { /* ignore quota */ }
  emit();
}

// ── Pub/sub para a lista reagir a alterações ──────────────────────────────
const listeners = new Set<() => void>();
function emit() { listeners.forEach(l => l()); }

export function listDrafts(type: string): DraftEntry[] {
  return readRaw(type).sort((a, b) => b.ts - a.ts);
}
export function getDraft(type: string, id: string): DraftEntry | null {
  return readRaw(type).find(d => d.id === id) ?? null;
}
export function deleteDraft(type: string, id: string) {
  writeRaw(type, readRaw(type).filter(d => d.id !== id));
}
export function upsertDraft(type: string, entry: DraftEntry) {
  writeRaw(type, [...readRaw(type).filter(d => d.id !== entry.id), entry]);
}

/** Lista reativa de rascunhos (para o menu/painel). */
export function useDrafts(type: string): DraftEntry[] {
  const [, force] = useState(0);
  useEffect(() => {
    const cb = () => force(n => n + 1);
    listeners.add(cb);
    const onStorage = (e: StorageEvent) => { if (e.key && e.key.startsWith(PREFIX)) cb(); };
    window.addEventListener('storage', onStorage);
    return () => { listeners.delete(cb); window.removeEventListener('storage', onStorage); };
  }, []);
  return listDrafts(type);
}

/** Rascunho de um formulário aberto (id fixo durante a edição). */
export function useFormDraft<T extends Record<string, any>>(
  type: string,
  opts: { isNew: boolean; id: string; isEmpty?: (data: T) => boolean },
) {
  const { isNew, id, isEmpty } = opts;
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  const load = useCallback((): Partial<T> | null => {
    if (!isNew || !id) return null;
    return (getDraft(type, id)?.data as Partial<T>) ?? null;
  }, [type, id, isNew]);

  const save = useCallback((data: T, title: string) => {
    if (!isNew || !id) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (isEmpty && isEmpty(data)) { deleteDraft(type, id); return; }
      upsertDraft(type, { id, title: (title || '').trim() || 'Sem título', ts: Date.now(), data });
    }, 400);
  }, [type, id, isNew, isEmpty]);

  const clear = useCallback(() => { if (id) deleteDraft(type, id); }, [type, id]);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  return { load, save, clear };
}
