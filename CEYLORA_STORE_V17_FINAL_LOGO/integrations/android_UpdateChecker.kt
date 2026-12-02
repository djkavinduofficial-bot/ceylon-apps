// Native Android Activity example; add INTERNET permission to AndroidManifest.xml.
// Call from onResume, or from an active-screen timer. Use your real versionCode.
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import org.json.JSONObject
import java.net.URL
import java.net.HttpURLConnection

class UpdateChecker(private val activity: Activity, private val base: String,
                    private val appId: String, private val installedCode: Long) {
    private var seen = -1L
    @Volatile private var checking = false
    fun check() {
        if (checking) return
        checking = true
        Thread {
            try {
                val conn = URL("${base.trimEnd('/')}/api/updates/$appId/android?installed=$installedCode").openConnection() as HttpURLConnection
                conn.connectTimeout = 10000; conn.readTimeout = 10000
                val d = try { JSONObject(conn.inputStream.bufferedReader().use { it.readText() }) } finally { conn.disconnect() }
                if (d.optBoolean("updateAvailable")) activity.runOnUiThread {
                    val code = d.getLong("code")
                    if (activity.isFinishing || activity.isDestroyed || seen == code) return@runOnUiThread
                    seen = code
                    val url = URL(URL(base.trimEnd('/') + "/"), d.getString("updateUrl")).toString()
                    AlertDialog.Builder(activity).setTitle("Update available • " + d.getString("version"))
                        .setMessage(d.optString("message"))
                        .setPositiveButton("Update") { _, _ -> activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                        .setNegativeButton("Later", null).show()
                }
            } catch (_: Exception) { /* Offline or unavailable: retry next check. */ }
            finally { checking = false }
        }.start()
    }
}
