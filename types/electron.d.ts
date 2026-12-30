export interface BiometricDeviceStatus {
  online: boolean;
  ip: string;
  deviceInfo?: string;
  lastSync?: string;
  error?: string;
}

export interface BiometricScanData {
  employeeNo: string;
  memberName?: string | null;
  memberId?: string | null;
  time: string;
  action?: "check_in" | "check_out" | "already_recorded";
  attendanceStatus?: string;
  status: "granted" | "denied" | "unknown";
}

export interface ElectronAPI {
  isDesktop?: boolean;
  getAppVersion: () => Promise<string>;
  getServerUrl: () => Promise<string>;
  setServerUrl: (url: string) => Promise<string>;
  resetServerUrl: () => Promise<string>;
  minimizeWindow: () => void;
  maximizeWindow: () => void;
  closeWindow: () => void;
  getBiometricStatus: () => Promise<BiometricDeviceStatus>;
  syncBiometricNow: () => Promise<{ ok: boolean; count?: number; error?: string; events?: BiometricScanData[] }>;
  testBiometricDevice: () => Promise<{ ok: boolean; ip?: string; device?: unknown; error?: string }>;
  triggerDeviceBeep: () => Promise<{ ok: boolean; error?: string }>;
  enrollBiometric?: (payload: { employeeNo: string; name?: string }) => Promise<{
    ok: boolean;
    employeeNo?: string;
    fingerData?: string;
    code?: string;
    error?: string;
  }>;
  onBiometricScan: (callback: (data: BiometricScanData) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
