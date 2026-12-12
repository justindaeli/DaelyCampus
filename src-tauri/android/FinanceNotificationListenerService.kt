package id.daelycampus.app

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import org.json.JSONObject
import org.json.JSONArray

/**
 * FinanceNotificationListenerService
 *
 * Layanan opsional Android untuk menangkap notifikasi transaksi dari aplikasi
 * bank & e-wallet Indonesia yang masuk whitelist. Teks notifikasi diproses
 * lokal oleh aplikasi dan hanya ikut tersinkron jika pengguna mengaktifkan sync.
 *
 * Keamanan & Privasi:
 * - Tidak pernah meminta, membaca, atau menyimpan PIN, kata sandi, atau kode OTP.
 * - Mengabaikan notifikasi yang mengandung kata "OTP", "kode verifikasi", atau "rahasia".
 */
class FinanceNotificationListenerService : NotificationListenerService() {

    companion object {
        private const val TAG = "DaelyCampusNotif"

        // Whitelist eksklusif aplikasi bank & e-wallet Indonesia
        private val ALLOWED_PACKAGES = setOf(
            "com.gojek.gopay",                    // GoPay
            "com.gojek.app",                      // Gojek / GoPay
            "id.co.bankbkemobile.digitalbank",    // SeaBank
            "id.dana",                            // DANA
            "ovo.id",                             // OVO
            "com.shopee.id",                      // ShopeePay
            "com.bca",                            // BCA mobile
            "com.bca.mybca.omni.android",         // myBCA
            "id.bmri.livin",                      // Livin' by Mandiri
            "id.co.bri.brimo"                     // BRImo
        )

        private val SENSITIVE_OTP_REGEX = Regex(
            pattern = "(?i)\\b(otp|kode\\s+verifikasi|kode\\s+rahasia|pin\\s+transaksi|jangan\\s+berikan)\\b"
        )
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return
        if (!ALLOWED_PACKAGES.contains(pkg)) return

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
        val body = if (bigText.length > text.length) bigText else text

        if (body.isEmpty()) return

        // Tolak semua notifikasi sensitif (OTP / verifikasi)
        val combined = "$title $body"
        if (SENSITIVE_OTP_REGEX.containsMatchIn(combined)) {
            Log.d(TAG, "Notifikasi sensitif/OTP diabaikan demi keamanan.")
            return
        }

        val payload = JSONObject().apply {
            put("packageName", pkg)
            put("title", title)
            put("text", body)
            put("timestamp", sbn.postTime)
        }

        FinanceNotificationQueue.enqueue(applicationContext, payload.toString())
    }
}

object FinanceNotificationQueue {
    const val ACTION_FINANCE_NOTIF = "id.daelycampus.app.FINANCE_NOTIF"
    private const val PREFS_NAME = "finance-notification-queue"
    private const val QUEUE_KEY = "pending"
    private val lock = Any()

    fun hasPending(context: android.content.Context): Boolean = synchronized(lock) {
        val preferences = context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
        runCatching { JSONArray(preferences.getString(QUEUE_KEY, "[]")).length() > 0 }
            .getOrDefault(false)
    }

    fun enqueue(context: android.content.Context, payload: String) {
        synchronized(lock) {
            val preferences = context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
            val queue = runCatching { JSONArray(preferences.getString(QUEUE_KEY, "[]")) }
                .getOrElse { JSONArray() }
            if (queue.length() >= 100) queue.remove(0)
            queue.put(JSONObject(payload))
            preferences.edit().putString(QUEUE_KEY, queue.toString()).commit()
        }
        context.sendBroadcast(android.content.Intent(ACTION_FINANCE_NOTIF).setPackage(context.packageName))
    }

    fun drain(context: android.content.Context): List<String> = synchronized(lock) {
        val preferences = context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
        val queue = runCatching { JSONArray(preferences.getString(QUEUE_KEY, "[]")) }
            .getOrElse { JSONArray() }
        preferences.edit().putString(QUEUE_KEY, "[]").commit()
        List(queue.length()) { index -> queue.getJSONObject(index).toString() }
    }
}
