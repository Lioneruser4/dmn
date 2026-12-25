/**
 * Render WebSocket Server Configuration
 *
 * Resolution order:
 * 1. Runtime Firestore config (`app_config/server.serverUrl`) — updated from Admin Panel
 * 2. Environment variable (`VITE_SERVER_URL`) — set in `.env` or hosting dashboard
 * 3. Empty string (triggers instant playable Bot/Practice mode until Render URL is provided)
 */

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function getEnvServerUrl(): string {
  const envUrl = import.meta.env.VITE_SERVER_URL;
  return typeof envUrl === 'string' ? normalizeServerUrl(envUrl) : '';
}

export function toWebSocketUrl(httpUrl: string): string {
  const normalized = normalizeServerUrl(httpUrl);
  if (!normalized) return '';
  if (normalized.startsWith('https://')) {
    return normalized.replace('https://', 'wss://');
  }
  if (normalized.startsWith('http://')) {
    return normalized.replace('http://', 'ws://');
  }
  return normalized;
}
