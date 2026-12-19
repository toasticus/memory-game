import type { ContentBank, Face, Identity } from '../model/types';

export interface Bank {
  raw: ContentBank;
  identity: Map<string, Identity>;
  face: Map<string, Face>;
}

export async function loadBank(): Promise<Bank> {
  const res = await fetch(`${import.meta.env.BASE_URL}content/bank.json`);
  if (!res.ok) throw new Error(`Could not load the people bank (${res.status})`);
  const raw = (await res.json()) as ContentBank;
  return { raw, identity: new Map(raw.identities.map((i) => [i.id, i])), face: new Map(raw.faces.map((f) => [f.id, f])) };
}

export function imageUrl(file: string) {
  return `${import.meta.env.BASE_URL}content/faces/${file}`;
}
