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

    configure_release_signing(generated_main.parent.parent)


def configure_release_signing(app_dir: Path) -> None:
    properties_path = app_dir.parent / "keystore.properties"
    if not properties_path.is_file():
        return

    gradle_files = list(app_dir.glob("build.gradle.kts"))
    if len(gradle_files) != 1:
        raise RuntimeError("Expected one generated Android app/build.gradle.kts")

    gradle_path = gradle_files[0]
    gradle = gradle_path.read_text(encoding="utf-8")
    if 'rootProject.file("keystore.properties")' not in gradle:
        build_types = re.search(r"(?m)^([ \t]*)buildTypes\s*\{\s*$", gradle)
        if not build_types:
            raise RuntimeError("Could not find buildTypes in generated Android Gradle file")

        indent = build_types.group(1)
        nested_indent = indent + "    "
        signing_config = "\n".join(
            [
                f"{indent}signingConfigs {{",
                f'{nested_indent}create("release") {{',
                f'{nested_indent}    val keystorePropertiesFile = rootProject.file("keystore.properties")',
                f"{nested_indent}    val keystoreProperties = Properties()",
                f"{nested_indent}    keystoreProperties.load(FileInputStream(keystorePropertiesFile))",
                f'{nested_indent}    keyAlias = keystoreProperties["keyAlias"] as String',
                f'{nested_indent}    keyPassword = keystoreProperties["password"] as String',
                f'{nested_indent}    storeFile = file(keystoreProperties["storeFile"] as String)',
                f'{nested_indent}    storePassword = keystoreProperties["password"] as String',
                f"{nested_indent}}}",
                f"{indent}}}",
                "",
            ]
        )
        gradle = gradle[:build_types.start()] + signing_config + gradle[build_types.start():]

    if "signingConfig = signingConfigs.getByName(\"release\")" not in gradle:
        release_config = re.search(
            r"(?m)^([ \t]*)(?:getByName\(\"release\"\)|release)\s*\{\s*$",
            gradle,
        )
        if not release_config:
            raise RuntimeError("Could not find the release build type in generated Android Gradle file")
        insertion = release_config.end()
        gradle = (
            gradle[:insertion]
            + '\n'
            + release_config.group(1)
            + '    signingConfig = signingConfigs.getByName("release")'
            + gradle[insertion:]
        )

    for required_import in ("import java.io.FileInputStream", "import java.util.Properties"):
        if required_import not in gradle:
            gradle = required_import + "\n" + gradle

    gradle_path.write_text(gradle, encoding="utf-8")


if __name__ == "__main__":
    root = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
    integrate(root / "src-tauri" / "gen" / "android" / "app" / "src" / "main", root / "src-tauri" / "android")
