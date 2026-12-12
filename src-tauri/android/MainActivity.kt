package id.daelycampus.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import org.json.JSONObject

class MainActivity : TauriActivity() {
    private var financeReceiver: BroadcastReceiver? = null
    private var financeWebView: WebView? = null
    private var bridgeCheckPending = false
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        financeWebView = webView
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                dispatchPendingNotifications()
            }
        }
        financeReceiver = receiver
        val filter = IntentFilter(FinanceNotificationQueue.ACTION_FINANCE_NOTIF)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(receiver, filter)
        }
        dispatchPendingNotifications()
    }

    override fun onResume() {
        super.onResume()
        dispatchPendingNotifications()
    }

    override fun onDestroy() {
        financeReceiver?.let { unregisterReceiver(it) }
        financeReceiver = null
        financeWebView = null
        bridgeCheckPending = false
        mainHandler.removeCallbacksAndMessages(null)
        super.onDestroy()
    }

    private fun dispatchPendingNotifications() {
        val webView = financeWebView ?: return
        if (!FinanceNotificationQueue.hasPending(this)) return
        if (bridgeCheckPending) return
        bridgeCheckPending = true
        webView.evaluateJavascript("typeof window.__DAELYCAMPUS_ON_NOTIF__ === 'function'") { result ->
            bridgeCheckPending = false
            if (financeWebView !== webView) return@evaluateJavascript
            if (result != "true") {
                mainHandler.postDelayed({ dispatchPendingNotifications() }, 1000)
                return@evaluateJavascript
            }
            FinanceNotificationQueue.drain(this).forEach { payload ->
                val safePayload = runCatching { JSONObject(payload).toString() }.getOrNull() ?: return@forEach
                webView.evaluateJavascript("window.__DAELYCAMPUS_ON_NOTIF__($safePayload)", null)
            }
        }
    }
}
