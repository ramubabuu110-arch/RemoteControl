package expo.modules.tvcontrol

import android.app.*
import android.content.Intent
import android.os.IBinder

/** Foreground service so Android doesn't kill the app (and the Supabase connection). */
class KeepAliveService : Service() {
  override fun onBind(i: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val channelId = "tv_keepalive"
    val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    nm.createNotificationChannel(
      NotificationChannel(channelId, "TV Remote", NotificationManager.IMPORTANCE_MIN)
    )
    val n = Notification.Builder(this, channelId)
      .setContentTitle("Classroom TV Remote active")
      .setSmallIcon(android.R.drawable.ic_menu_manage)
      .build()
    startForeground(1, n)
    return START_STICKY
  }
}
