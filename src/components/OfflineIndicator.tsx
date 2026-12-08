import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="offline-banner" role="status">
      <WifiOff aria-hidden="true" size={14} />
      <span>Sem conexão — os dados em cache continuam visíveis.</span>
    </div>
  );
}
