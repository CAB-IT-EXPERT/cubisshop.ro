import type { AppUser, PlatformAccess, UserRole } from '../types';
import type { AppUserPayload } from '../services/api';

export type UserStatus = 'all' | 'active' | 'inactive';
export const roles: Record<UserRole, string>;
export const platforms: Record<PlatformAccess, string>;
export const statuses: Record<UserStatus, string>;
export function isPrimary(row?: AppUser | null): boolean;
export function canRemove(row: AppUser | null, currentId?: string): boolean;
export function draftFor(row?: AppUser | null): AppUserPayload;
export function prepareUser(form: AppUserPayload, editing: boolean): AppUserPayload;
export function initials(row: AppUser): string;
export function userList(rows: AppUser[], search: string, status: UserStatus, alphabetical: boolean, page: number, size: number): {
  items: AppUser[];
  count: number;
  pages: number;
  current: number;
  start: number;
  totals: Record<UserStatus, number>;
};
