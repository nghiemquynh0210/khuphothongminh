import React from "react";
import { Wifi, WifiOff, X } from "lucide-react";
import { useNetworkStatus } from "../../hooks/useNetworkStatus";

export const NetworkStatusBanner: React.FC = () => {
  const { isOnline, justReconnected, dismissReconnected } = useNetworkStatus();

  if (isOnline && !justReconnected) {
    return null;
  }

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="network-status-offline"
        className="fixed top-2 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-auto sm:max-w-xl z-[80] bg-amber-950 text-amber-50 border border-amber-600/80 rounded-xl shadow-lg px-3.5 py-2.5 flex items-center gap-2.5 text-xs"
        style={{ marginTop: "env(safe-area-inset-top, 0px)" }}
      >
        <WifiOff size={16} className="text-amber-300 shrink-0" aria-hidden="true" />
        <span className="font-semibold leading-snug">
          Đang mất kết nối mạng — Dữ liệu đang nhập được giữ nháp cục bộ
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="network-status-reconnected"
      className="fixed top-2 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-auto sm:max-w-md z-[80] bg-emerald-950 text-emerald-50 border border-emerald-600/80 rounded-xl shadow-lg px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
      style={{ marginTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="flex items-center gap-2">
        <Wifi size={16} className="text-emerald-300 shrink-0" aria-hidden="true" />
        <span className="font-semibold">
          Đã khôi phục kết nối mạng — Hệ thống sẵn sàng đồng bộ Cloud
        </span>
      </div>
      <button
        type="button"
        onClick={dismissReconnected}
        aria-label="Đóng thông báo kết nối mạng"
        className="p-1 rounded-lg hover:bg-white/10 text-emerald-200 cursor-pointer shrink-0"
      >
        <X size={14} />
      </button>
    </div>
  );
};

export default NetworkStatusBanner;
