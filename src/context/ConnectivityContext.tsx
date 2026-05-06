import React, { createContext, useContext, useEffect, useState } from 'react';
import { connectivityService } from '../services/ConnectivityService';

interface ConnectivityContextValue {
  isOnline: boolean;
}

const ConnectivityContext = createContext<ConnectivityContextValue>({ isOnline: true });

export function ConnectivityProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(() => connectivityService.isOnline());

  useEffect(() => {
    connectivityService.onStatusChange((online) => {
      setIsOnline(online);
    });
    connectivityService.startMonitoring();

    return () => {
      connectivityService.stopMonitoring();
    };
  }, []);

  return (
    <ConnectivityContext.Provider value={{ isOnline }}>
      {children}
    </ConnectivityContext.Provider>
  );
}

export function useConnectivity(): ConnectivityContextValue {
  return useContext(ConnectivityContext);
}
