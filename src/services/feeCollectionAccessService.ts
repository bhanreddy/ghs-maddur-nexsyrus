import { api } from './apiClient';

export interface FeeCollectionAccess {
  allowed: boolean;
  code?: string;
  message?: string;
}

export const FeeCollectionAccessService = {
  check: () => api.get<FeeCollectionAccess>('/fees/collection-access', undefined, { silent: true }),
  request: (note: string) => api.post('/fees/collection-access/request', { note }, { silent: true }),
};
