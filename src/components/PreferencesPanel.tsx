import { useState, useEffect } from 'react';
import type { Preferences } from '../models';
import {
  preferencesService,
  AUSTRALIAN_STATES,
  CARRIERS,
} from '../services/PreferencesService';

export function PreferencesPanel() {
  const [state, setState] = useState<string | null>(null);
  const [trainLine, setTrainLine] = useState<string | null>(null);
  const [carrier, setCarrier] = useState<string | null>(null);
  const [availableTrainLines, setAvailableTrainLines] = useState<string[]>([]);

  useEffect(() => {
    async function restorePreferences() {
      const saved = await preferencesService.loadPreferences();
      if (saved) {
        setState(saved.state);
        setCarrier(saved.carrier);
        if (saved.state) {
          const lines = preferencesService.getTrainLinesForState(saved.state);
          setAvailableTrainLines(lines);
          if (saved.trainLine && lines.includes(saved.trainLine)) {
            setTrainLine(saved.trainLine);
          } else {
            setTrainLine(null);
          }
        }
      }
    }
    restorePreferences();
  }, []);

  async function persistPreferences(prefs: Preferences) {
    await preferencesService.savePreferences(prefs);
  }

  function handleStateChange(newState: string) {
    const selectedState = newState || null;
    setState(selectedState);

    const lines = selectedState
      ? preferencesService.getTrainLinesForState(selectedState)
      : [];
    setAvailableTrainLines(lines);

    const newTrainLine =
      trainLine && lines.includes(trainLine) ? trainLine : null;
    setTrainLine(newTrainLine);

    persistPreferences({
      state: selectedState,
      trainLine: newTrainLine,
      carrier,
    });
  }

  function handleTrainLineChange(newTrainLine: string) {
    const selectedLine = newTrainLine || null;
    setTrainLine(selectedLine);
    persistPreferences({ state, trainLine: selectedLine, carrier });
  }

  function handleCarrierChange(newCarrier: string) {
    const selectedCarrier = newCarrier || null;
    setCarrier(selectedCarrier);
    persistPreferences({ state, trainLine, carrier: selectedCarrier });
  }

  return (
    <div>
      <div>
        <label htmlFor="state-select">State</label>
        <select
          id="state-select"
          value={state ?? ''}
          onChange={(e) => handleStateChange(e.target.value)}
        >
          <option value="">Select a state</option>
          {AUSTRALIAN_STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="trainline-select">Train Line</label>
        <select
          id="trainline-select"
          value={trainLine ?? ''}
          onChange={(e) => handleTrainLineChange(e.target.value)}
          disabled={!state || availableTrainLines.length === 0}
        >
          <option value="">Select a train line</option>
          {availableTrainLines.map((line) => (
            <option key={line} value={line}>
              {line}
            </option>
          ))}
        </select>
        {state && availableTrainLines.length === 0 && (
          <p>No train lines available for this state</p>
        )}
      </div>

      <div>
        <label htmlFor="carrier-select">Carrier</label>
        <select
          id="carrier-select"
          value={carrier ?? ''}
          onChange={(e) => handleCarrierChange(e.target.value)}
        >
          <option value="">Select a carrier</option>
          {CARRIERS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
