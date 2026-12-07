import os
import sys
import json
import urllib.request
import urllib.error


def run_manual_upsert_test():
    if os.environ.get("ALLOW_MANUAL_UPSERT_TEST") != "1":
        raise RuntimeError(
            "Manual test blocked by default. Set ALLOW_MANUAL_UPSERT_TEST=1 only in non-production environments."
        )

    supabase_url = os.environ.get("VITE_SUPABASE_URL", "").rstrip("/")
    service_role_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not supabase_url or not service_role_key:
        raise RuntimeError("Thiếu biến môi trường VITE_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.")

    headers = {
        "apikey": service_role_key,
        "Authorization": f"Bearer {service_role_key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=representation",
    }

    # Dữ liệu tổng hợp giả lập cho kiểm thử thủ công (không dùng PII cư dân thật)
    test_payload = [
        {
            "cccd": "000000000001",
            "full_name": "NGUYỄN VĂN KIỂM THỬ",
            "address": "01 Đường Mẫu, Khu phố 3, Phường An Phú, TP. Hồ Chí Minh",
            "permanent_address": "01 Đường Mẫu, Khu phố 3, Phường An Phú, TP. Hồ Chí Minh",
            "current_address": "01 Đường Mẫu, Khu phố 3, Phường An Phú, TP. Hồ Chí Minh",
            "workplace": None,
            "status": "Tạm trú",
        }
    ]

    endpoint = f"{supabase_url}/rest/v1/residents?on_conflict=cccd"
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(test_payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            result = json.loads(resp.read().decode("utf-8"))
            print("Success! Updated records:", len(result) if isinstance(result, list) else 1)
    except urllib.error.HTTPError as e:
        print("HTTPError:", e.code, file=sys.stderr)


if __name__ == "__main__":
    run_manual_upsert_test()
