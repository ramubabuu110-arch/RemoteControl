package expo.modules.tvcontrol

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Starts the app and keep-alive service after the panel reboots. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    try {
      ctx.startForegroundService(Intent(ctx, KeepAliveService::class.java))
      ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let {
        it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(it)
      }
    } catch (_: Exception) {}
  }
}
