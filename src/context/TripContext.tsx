import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { tripController } from '../services/TripController';
import type { Trip, CachedMeasurement } from '../models';

interface TripContextValue {
  trip: Trip | null;
  measurements: CachedMeasurement[];
  isActive: boolean;
  startTrip: () => Promise<void>;
  stopTrip: () => Promise<void>;
}

const TripContext = createContext<TripContextValue>({
  trip: null,
  measurements: [],
  isActive: false,
  startTrip: async () => {},
  stopTrip: async () => {},
});

export function TripProvider({ children }: { children: React.ReactNode }) {
  const [trip, setTrip] = useState<Trip | null>(tripController.getCurrentTrip());
  const [measurements, setMeasurements] = useState<CachedMeasurement[]>([]);
  const [isActive, setIsActive] = useState(tripController.isActive());

  const handleMeasurement = useCallback((measurement: CachedMeasurement) => {
    setMeasurements((prev) => [...prev, measurement]);
  }, []);

  useEffect(() => {
    tripController.onMeasurement(handleMeasurement);
  }, [handleMeasurement]);

  const startTrip = useCallback(async () => {
    const newTrip = await tripController.startTrip();
    setTrip(newTrip);
    setIsActive(true);
    setMeasurements([]);
  }, []);

  const stopTrip = useCallback(async () => {
    await tripController.stopTrip();
    setTrip(null);
    setIsActive(false);
  }, []);

  return (
    <TripContext.Provider value={{ trip, measurements, isActive, startTrip, stopTrip }}>
      {children}
    </TripContext.Provider>
  );
}

export function useTrip(): TripContextValue {
  return useContext(TripContext);
}
