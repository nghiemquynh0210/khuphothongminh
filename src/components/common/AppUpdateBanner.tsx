import React, { useEffect, useState } from "react";
import { Download, RefreshCw, ShieldCheck, X, Settings, AlertCircle } from "lucide-react";
import {
  applyPendingUpdateAction,
  dismissAppUpdateBanner,
  formatAppChannelLabel,
  getAppUpdateState,
  openDirectApkPermissionSettings,
  subscribeAppUpdate,
  type AppUpdateUiState,
} from "../../utils/appUpdater";

export const AppUpdateBanner: React.FC = () => {
  const [state, setState] = useState<AppUpdateUiState>(() => getAppUpdateState());

  useEffect(() => {
    return subscribeAppUpdate(setState);
  }, []);

  if (state.status === "idle" || state.status === "checking") {
    return null;
  }

  if (state.status === "up_to_date") {
    return (
      <div
        role="status"
        className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-5 sm:w-96 z-[70] bg-emerald-950 text-white rounded-2xl shadow-xl border border-emerald-700/60 p-3.5 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 text-xs">
          <ShieldCheck size={18} className="text-emerald-400 shrink-0" />
          <span>
            Ứng dụng đang ở phiên bản mới nhất <strong>v{state.currentVersion}</strong> ({formatAppChannelLabel(state.channel)}).
          </span>
        </div>
        <button
          type="button"
          onClick={dismissAppUpdateBanner}
          aria-label="Đóng thông báo"
          className="p-1 rounded-lg hover:bg-white/10 text-emerald-200 cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div
        role="alert"
        className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-5 sm:w-96 z-[70] bg-red-950 text-white rounded-2xl shadow-xl border border-red-700/70 p-3.5 flex items-start justify-between gap-3"
      >
        <div className="flex items-start gap-2.5 text-xs">
          <AlertCircle size={18} className="text-red-300 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Không thể cập nhật ứng dụng</p>
            <p className="text-red-100/90 mt-0.5">{state.message}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissAppUpdateBanner}
          aria-label="Đóng thông báo lỗi"
          className="p-1 rounded-lg hover:bg-white/10 text-red-200 cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>
    );
  }

  const info = state.info;
  const isMandatory = Boolean(info.mandatory);
  const targetVersion =
    info.action === "ota_update" ? info.latestBundleVersion : info.latestNativeVersion;

  return (
    <div
      role="dialog"
      aria-modal={isMandatory ? "true" : "false"}
      aria-label="Cập nhật ứng dụng KP3 An Phú"
      className={
        isMandatory
          ? "fixed inset-0 z-[90] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          : "fixed bottom-20 left-4 right-4 sm:left-auto sm:right-5 sm:w-[400px] z-[70]"
      }
    >
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-red-700 to-red-800 text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Download size={18} />
            <h2 className="text-sm font-bold">
              {state.status === "ready_to_reload"
                ? `Đã sẵn sàng bản cập nhật v${targetVersion}`
                : `Có phiên bản mới v${targetVersion}`}
            </h2>
          </div>
          {!isMandatory && (
            <button
              type="button"
              onClick={dismissAppUpdateBanner}
              aria-label="Đóng hộp thoại cập nhật"
              className="p-1 rounded-lg hover:bg-white/15 text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="p-4 space-y-3 text-xs text-slate-700">
          {info.releaseNotes && (
            <p className="leading-relaxed text-slate-600">{info.releaseNotes}</p>
          )}

          {state.status === "downloading" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-semibold text-slate-800">
                <span>Đang tải &amp; xác thực SHA-256...</span>
                <span>{state.percent}%</span>
              </div>
              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-200"
                  style={{ width: `${state.percent}%` }}
                />
              </div>
            </div>
          )}

          {state.status === "permission_required" && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
              <p className="font-semibold">{state.message}</p>
              <button
                type="button"
                onClick={() => void openDirectApkPermissionSettings()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 cursor-pointer"
              >
                <Settings size={14} /> Mở Cài đặt cấp quyền
              </button>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            {!isMandatory && state.status !== "downloading" && (
              <button
                type="button"
                onClick={dismissAppUpdateBanner}
                className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Để sau
              </button>
            )}

            {state.status === "ready_to_reload" && (
              <button
                type="button"
                onClick={() => void applyPendingUpdateAction()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold hover:bg-emerald-800 cursor-pointer"
              >
                <RefreshCw size={14} /> Áp dụng &amp; Khởi động lại
              </button>
            )}

            {(state.status === "available" || state.status === "permission_required") && (
              <button
                type="button"
                onClick={() => void applyPendingUpdateAction()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-700 text-white font-bold hover:bg-red-800 cursor-pointer"
              >
                <Download size={14} />
                {info.platform === "web"
                  ? "Tải lại để cập nhật"
                  : info.action === "native_direct_apk"
                    ? "Tải & Cài đặt ngay"
                    : info.platform === "ios"
                      ? "Mở App Store / TestFlight"
                      : "Cập nhật qua Google Play"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
