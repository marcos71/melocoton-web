import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void): () => void {
  return onlineManager.subscribe(() => onChange())
}

/** Whether the device is online, as TanStack Query sees it: the same signal that pauses its reads. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => onlineManager.isOnline())
}
