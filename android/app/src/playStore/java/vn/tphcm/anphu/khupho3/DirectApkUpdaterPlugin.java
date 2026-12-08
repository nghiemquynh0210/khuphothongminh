package vn.tphcm.anphu.khupho3;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Google Play flavor stub: contains zero direct APK download or installation code
 * to remain 100% compliant with Google Play Store policy (no REQUEST_INSTALL_PACKAGES).
 */
@CapacitorPlugin(name = "DirectApkUpdater")
public class DirectApkUpdaterPlugin extends Plugin {
    @PluginMethod
    public void getDistributionInfo(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("channel", "playStore");
        ret.put("supportsDirectApk", false);
        ret.put("canRequestPackageInstalls", false);
        ret.put("versionName", BuildConfig.VERSION_NAME);
        ret.put("versionCode", BuildConfig.VERSION_CODE);
        call.resolve(ret);
    }

    @PluginMethod
    public void openUnknownSourcesSettings(PluginCall call) {
        call.reject("Bản Google Play không hỗ trợ cài đặt APK trực tiếp.");
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        call.reject("Bản Google Play cập nhật thông qua Google Play Store.");
    }
}
