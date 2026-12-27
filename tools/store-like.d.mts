export interface StorePlayer { userId: string; username: string; displayName: string }
export function startStore(players: Record<string, StorePlayer>, credentials?: { id: string; secret: string }): Promise<{ env: Record<string, string>; expire(token: string): boolean; stop(): Promise<void> }>;
export function startProxy(target: () => number, prefix?: string): Promise<{ url: string; stop(): Promise<void> }>;
