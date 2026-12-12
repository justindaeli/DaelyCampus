from pathlib import Path
import re
import shutil
import sys


def integrate(generated_main: Path, source_dir: Path) -> None:
    manifests = list(generated_main.rglob("AndroidManifest.xml"))
    activities = list(generated_main.rglob("MainActivity.kt"))
    if len(manifests) != 1 or len(activities) != 1:
        raise RuntimeError("Expected one generated Android manifest and MainActivity.kt")

    activity = activities[0]
    source_activity = source_dir / "MainActivity.kt"
    service_source = source_dir / "FinanceNotificationListenerService.kt"
    package_match = re.search(r"^package\s+([\w.]+)", source_activity.read_text(), re.MULTILINE)
    if not package_match:
        raise RuntimeError("Could not read the Android Kotlin package name")

    package_name = package_match.group(1)
    package_dir = generated_main / "java" / Path(*package_name.split("."))
    package_dir.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source_activity, package_dir / "MainActivity.kt")
    shutil.copyfile(service_source, package_dir / "FinanceNotificationListenerService.kt")

    manifest_path = manifests[0]
    manifest = manifest_path.read_text(encoding="utf-8")
    service_name = f"{package_name}.FinanceNotificationListenerService"
    if service_name not in manifest:
        service = (
            f'        <service android:name="{service_name}" '
            'android:label="DaelyCampus Auto-Catat" '
            'android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE" '
            'android:exported="true">\n'
            '            <intent-filter>\n'
            '                <action android:name="android.service.notification.NotificationListenerService" />\n'
            '            </intent-filter>\n'
            '        </service>\n'
        )
        closing_application = manifest.rfind("</application>")
        if closing_application < 0:
            raise RuntimeError("Generated Android manifest has no application element")
        manifest = manifest[:closing_application] + service + manifest[closing_application:]
        manifest_path.write_text(manifest, encoding="utf-8")


if __name__ == "__main__":
    root = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
    integrate(root / "src-tauri" / "gen" / "android" / "app" / "src" / "main", root / "src-tauri" / "android")
