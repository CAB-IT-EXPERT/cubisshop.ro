export type Network = { id: string; label: string; color: string; host: string; example: string; path: string };
export type Profile = { network: string; url: string };
type Draft = { profiles: Profile[]; version: string };
type Response = Draft | { error: string; conflict?: boolean };
export type SocialState = {
  rows: Profile[]; valid: Profile[]; busy: boolean; loaded: boolean; saved: boolean;
  dirty: boolean; error: string; conflict: boolean; canSave: boolean;
};
export const networks: Network[];
export function filterNetworks(query: string): Network[];
export function profileUrl(id: string, value: string): string;
export function validProfiles(rows: Profile[]): Profile[];
export function request(base: string, token: string, draft?: Draft): Promise<Response>;
export function createEditor(send: (draft?: Draft) => Promise<Response>, render: (state: SocialState) => void): {
  load(): Promise<void>; save(): Promise<void>; reset(): void; dispose(): void;
  move(id: string, offset: number): void; add(id: string): void; set(id: string, url: string): void; remove(id: string): void;
};
