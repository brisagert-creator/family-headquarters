// Minimal typings for the parts of the Cast Web Receiver Framework (CAF v3) this app uses.
// The framework is loaded from Google's CDN by receiver.html; it is not bundled.

declare namespace cast.framework {
  namespace system {
    enum MessageType {
      JSON = 'JSON',
    }
    enum EventType {
      READY = 'ready',
      SENDER_CONNECTED = 'senderconnected',
      SENDER_DISCONNECTED = 'senderdisconnected',
    }
    interface SenderEvent {
      senderId: string;
    }
  }
  namespace ui {
    class UiConfig {
      touchScreenOptimizedApp: boolean;
    }
  }
  interface CustomMessageEvent {
    senderId: string;
    data: unknown;
  }
  class CastReceiverOptions {
    disableIdleTimeout: boolean;
    customNamespaces: Record<string, system.MessageType>;
    uiConfig: ui.UiConfig;
  }
  class CastReceiverContext {
    static getInstance(): CastReceiverContext;
    start(options: CastReceiverOptions): void;
    addCustomMessageListener(ns: string, cb: (ev: CustomMessageEvent) => void): void;
    sendCustomMessage(ns: string, senderId: string | undefined, data: unknown): void;
    addEventListener(type: system.EventType, cb: (ev: system.SenderEvent) => void): void;
    getSenders(): unknown[];
  }
}
