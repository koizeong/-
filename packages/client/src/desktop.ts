/** デスクトップ版(Electron)が渡す口。ブラウザで開いたときは undefined */
export interface DesktopBridge {
  setHosting(on: boolean): Promise<HostingStatus>;
  hostingStatus(): Promise<HostingStatus & { remote: boolean }>;
  connect(address: string): Promise<{ ok: boolean; error?: string }>;
  goHome(): Promise<void>;
  openModsFolder(): Promise<string>;
  restart(): Promise<void>;
  /** 画面の拡大(1 = 標準)。古い版のデスクトップ版にはない */
  setZoom?(factor: number): Promise<void>;
}

export interface HostingStatus {
  hosting: boolean;
  /** 自分の PC のアドレス(IPv4) */
  addresses: string[];
  /** ほかの PC から入ってもらう番号 */
  port: number;
}

export const desktop: DesktopBridge | undefined = typeof window === "undefined" ? undefined : (window as unknown as { desktop?: DesktopBridge }).desktop;
