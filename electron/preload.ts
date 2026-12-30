import { contextBridge, ipcRenderer } from "electron";

// Expose safe IPC APIs to the React / Next.js renderer process
contextBridge.exposeInMainWorld("electronAPI", {
  isDesktop: true,
  getAppVersion: () => ipcRenderer.invoke("get-app-version"),
  getServerUrl: () => ipcRenderer.invoke("get-server-url"),
  setServerUrl: (url: string) => ipcRenderer.invoke("set-server-url", url),
  resetServerUrl: () => ipcRenderer.invoke("reset-server-url"),
  minimizeWindow: () => ipcRenderer.send("minimize-window"),
  maximizeWindow: () => ipcRenderer.send("maximize-window"),
  closeWindow: () => ipcRenderer.send("close-window"),
  getBiometricStatus: () => ipcRenderer.invoke("biometric:get-status"),
  syncBiometricNow: () => ipcRenderer.invoke("biometric:sync-now"),
  testBiometricDevice: () => ipcRenderer.invoke("biometric:test-device"),
  triggerDeviceBeep: () => ipcRenderer.invoke("biometric:trigger-beep"),
  enrollBiometric: (payload: { employeeNo: string; name?: string }) =>
    ipcRenderer.invoke("biometric:enroll-fingerprint", payload),
  onBiometricScan: (callback: (data: unknown) => void) => {
    const listener = (_event: unknown, value: unknown) => callback(value);
    ipcRenderer.on("biometric-scan-event", listener);
    return () => {
      ipcRenderer.removeListener("biometric-scan-event", listener);
    };
  },
});
