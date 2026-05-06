import { useConnectivity } from '../context/ConnectivityContext';

export function OfflineIndicator() {
  const { isOnline } = useConnectivity();

  if (isOnline) return null;

  return (
    <div
      role="alert"
      style={{
        background: '#ff5252',
        color: 'white',
        padding: '8px 16px',
        textAlign: 'center',
        fontWeight: 500,
      }}
    >
      ⚠️ You are offline — measurements will be saved locally
    </div>
  );
}
