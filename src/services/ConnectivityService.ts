const HEALTH_CHECK_URL = '/api/health';
const HEALTH_CHECK_INTERVAL_MS = 30000; // 30 seconds per design SYNC_CONFIG.syncIntervalMs
const HEALTH_CHECK_TIMEOUT_MS = 5000;

type StatusChangeCallback = (online: boolean) => void;

export class ConnectivityService {
  private online: boolean;
  private callbacks: StatusChangeCallback[] = [];
  private healthCheckIntervalId: ReturnType<typeof setInterval> | null = null;
  private handleOnline: () => void;
  private handleOffline: () => void;

  constructor() {
    this.online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.handleOnline = () => this.setOnline(true);
    this.handleOffline = () => this.setOnline(false);
  }

  isOnline(): boolean {
    return this.online;
  }

  onStatusChange(callback: StatusChangeCallback): void {
    this.callbacks.push(callback);
  }

  startMonitoring(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
    }
    this.healthCheckIntervalId = setInterval(() => {
      this.performHealthCheck();
    }, HEALTH_CHECK_INTERVAL_MS);
  }

  stopMonitoring(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
    }
    if (this.healthCheckIntervalId !== null) {
      clearInterval(this.healthCheckIntervalId);
      this.healthCheckIntervalId = null;
    }
  }

  destroy(): void {
    this.stopMonitoring();
    this.callbacks = [];
  }

  private setOnline(value: boolean): void {
    if (this.online !== value) {
      this.online = value;
      this.notifyCallbacks();
    }
  }

  private notifyCallbacks(): void {
    for (const callback of this.callbacks) {
      callback(this.online);
    }
  }

  private async performHealthCheck(): Promise<void> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);

      const response = await fetch(HEALTH_CHECK_URL, {
        method: 'HEAD',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      this.setOnline(response.ok);
    } catch {
      this.setOnline(false);
    }
  }
}

export const connectivityService = new ConnectivityService();
