package vn.tphcm.anphu.khupho3;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Internal directApk flavor self-updater:
 * - Strictly enforces HTTPS + trusted host allowlist
 * - Verifies SHA-256 checksum before invoking system PackageInstaller via FileProvider
 * - Respects Android 8+ canRequestPackageInstalls permission flow cleanly
 */
@CapacitorPlugin(name = "DirectApkUpdater")
public class DirectApkUpdaterPlugin extends Plugin {
    private static final Set<String> TRUSTED_HOSTS = new HashSet<>(Arrays.asList(
            "bdhkp3.vercel.app",
            "github.com",
            "objects.githubusercontent.com",
            "release-assets.githubusercontent.com"
    ));
    private static final long MAX_APK_BYTES = 150L * 1024L * 1024L;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getDistributionInfo(PluginCall call) {
        Context ctx = getContext();
        boolean canInstall = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            canInstall = ctx.getPackageManager().canRequestPackageInstalls();
        }
        JSObject ret = new JSObject();
        ret.put("channel", "directApk");
        ret.put("supportsDirectApk", true);
        ret.put("canRequestPackageInstalls", canInstall);
        ret.put("versionName", BuildConfig.VERSION_NAME);
        ret.put("versionCode", BuildConfig.VERSION_CODE);
        call.resolve(ret);
    }

    @PluginMethod
    public void openUnknownSourcesSettings(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        }
        JSObject ret = new JSObject();
        ret.put("opened", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String rawUrl = call.getString("url", "").trim();
        final String expectedSha256 = call.getString("sha256", "").trim().toLowerCase(Locale.ROOT);
        final String version = call.getString("version", "latest").trim();

        if (!isTrustedHttpsUrl(rawUrl)) {
            call.reject("Liên kết tải APK không thuộc nguồn tin cậy HTTPS.");
            return;
        }
        if (expectedSha256.length() != 64 || !expectedSha256.matches("^[0-9a-f]{64}$")) {
            call.reject("Thiếu mã kiểm tra toàn vẹn SHA-256 hợp lệ cho tệp APK.");
            return;
        }

        final Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            JSObject ret = new JSObject();
            ret.put("status", "permission_required");
            ret.put("message", "Vui lòng cấp quyền 'Cài đặt ứng dụng không xác định' cho KP3 An Phú.");
            call.resolve(ret);
            return;
        }

        executor.execute(() -> {
            File outFile = null;
            HttpURLConnection conn = null;
            try {
                File updatesDir = new File(ctx.getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IllegalStateException("Không thể tạo thư mục tạm để tải bản cập nhật.");
                }
                String safeVer = version.replaceAll("[^a-zA-Z0-9._-]", "_");
                outFile = new File(updatesDir, "kp3-an-phu-" + safeVer + ".apk");
                if (outFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    outFile.delete();
                }

                conn = openValidatedConnection(rawUrl, 0);
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    throw new IllegalStateException("Máy chủ trả mã lỗi HTTP " + status + " khi tải APK.");
                }

                long contentLength = conn.getContentLengthLong();
                if (contentLength > MAX_APK_BYTES) {
                    throw new IllegalStateException("Kích thước tệp APK vượt quá giới hạn an toàn.");
                }

                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long totalRead = 0;
                int lastPercent = -1;

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream fos = new FileOutputStream(outFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        totalRead += read;
                        if (totalRead > MAX_APK_BYTES) {
                            throw new IllegalStateException("Tệp APK tải xuống vượt giới hạn dung lượng.");
                        }
                        digest.update(buffer, 0, read);
                        fos.write(buffer, 0, read);
                        if (contentLength > 0) {
                            int pct = (int) Math.min(100, (totalRead * 100L) / contentLength);
                            if (pct != lastPercent && (pct == 100 || pct - lastPercent >= 2)) {
                                lastPercent = pct;
                                JSObject progress = new JSObject();
                                progress.put("percent", pct);
                                progress.put("downloadedBytes", totalRead);
                                progress.put("totalBytes", contentLength);
                                notifyListeners("downloadProgress", progress);
                            }
                        }
                    }
                    fos.flush();
                }

                String actualSha256 = toHex(digest.digest());
                if (!actualSha256.equalsIgnoreCase(expectedSha256)) {
                    //noinspection ResultOfMethodCallIgnored
                    outFile.delete();
                    call.reject("Kiểm tra SHA-256 thất bại — tệp APK có thể bị lỗi hoặc thay đổi.");
                    return;
                }

                Uri contentUri = FileProvider.getUriForFile(
                        ctx,
                        ctx.getPackageName() + ".fileprovider",
                        outFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(installIntent);

                JSObject ret = new JSObject();
                ret.put("status", "installer_launched");
                ret.put("sha256", actualSha256);
                ret.put("bytes", totalRead);
                call.resolve(ret);
            } catch (Exception ex) {
                if (outFile != null && outFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    outFile.delete();
                }
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Không thể tải và cài đặt tệp APK.");
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    private HttpURLConnection openValidatedConnection(String currentUrl, int depth) throws Exception {
        if (depth > 5) {
            throw new IllegalStateException("Quá nhiều chuyển hướng khi tải APK.");
        }
        if (!isTrustedHttpsUrl(currentUrl)) {
            throw new SecurityException("Chuyển hướng tới máy chủ không tin cậy: " + currentUrl);
        }
        HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setRequestProperty("User-Agent", "KP3AnPhu-DirectUpdater/" + BuildConfig.VERSION_NAME);
        int code = conn.getResponseCode();
        if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
            String location = conn.getHeaderField("Location");
            conn.disconnect();
            if (location == null || location.trim().isEmpty()) {
                throw new IllegalStateException("Thiếu địa chỉ chuyển hướng khi tải APK.");
            }
            URL resolved = new URL(new URL(currentUrl), location.trim());
            return openValidatedConnection(resolved.toString(), depth + 1);
        }
        return conn;
    }

    private boolean isTrustedHttpsUrl(String rawUrl) {
        if (rawUrl == null || !rawUrl.startsWith("https://")) return false;
        try {
            URL parsed = new URL(rawUrl);
            String host = parsed.getHost() != null ? parsed.getHost().toLowerCase(Locale.ROOT) : "";
            return TRUSTED_HOSTS.contains(host);
        } catch (Exception e) {
            return false;
        }
    }

    private String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.ROOT, "%02x", b));
        }
        return sb.toString();
    }
}
