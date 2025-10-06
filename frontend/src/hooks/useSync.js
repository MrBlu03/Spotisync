import { useContext } from 'react';
import { useSyncContext } from '../context/SyncContext';

export const useSync = () => {
  return useSyncContext();
};