package expo.modules.tvcontrol

import android.app.ActivityManager
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TvControlModule : Module() {
  private val ctx: Context get() = appContext.reactContext ?: throw IllegalStateException("No context")
  private val admin get() = ComponentName(ctx, TvAdminReceiver::class.java)
  private val dpm get() = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

  override fun definition() = ModuleDefinition {
    Name("TvControl")

    // 1. HOME
    AsyncFunction("goHome") { promise: Promise ->
      val svc = TvAccessibilityService.instance
      if (svc != null && svc.home()) promise.resolve("home_ok")
      else {
        val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(i); promise.resolve("home_intent")
      }
    }

    // 2. CLOSE ALL APPS
    AsyncFunction("closeAllApps") { promise: Promise ->
      killBackground()
      val svc = TvAccessibilityService.instance
      if (svc == null) promise.reject("NO_ACCESSIBILITY", "Enable the accessibility service first", null)
      else svc.closeAllApps { promise.resolve(it) }
    }

    // 3. SCREEN OFF
    AsyncFunction("screenOff") { promise: Promise ->
      if (dpm.isAdminActive(admin)) { dpm.lockNow(); promise.resolve("screen_off") }
      else promise.reject("NO_ADMIN", "Grant device admin first", null)
    }

    // 4. SCREEN ON
    AsyncFunction("screenOn") { promise: Promise ->
      @Suppress("DEPRECATION")
      val wl = (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(
        PowerManager.FULL_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE,
        "classroomtv:wake"
      )
      wl.acquire(5000); promise.resolve("screen_on")
    }

    // 5. POWER OFF (real shutdown if allowed, else screen off)
    AsyncFunction("powerOff") { promise: Promise ->
      try { promise.resolve(tryShutdown()) }
      catch (e: Exception) { promise.reject("SHUTDOWN_FAILED", e.message, e) }
    }

    // ---- Setup helpers ----
    Function("isAccessibilityEnabled") { TvAccessibilityService.instance != null }
    Function("isAdminActive") { dpm.isAdminActive(admin) }

    Function("openAccessibilitySettings") {
      ctx.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    Function("requestDeviceAdmin") {
      val i = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
        .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, admin)
        .putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Needed to turn the screen off remotely.")
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      ctx.startActivity(i)
    }
    Function("requestIgnoreBattery") {
      val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      ctx.startActivity(i)
    }
    Function("startKeepAlive") {
      ctx.startForegroundService(Intent(ctx, KeepAliveService::class.java))
    }
  }

  private fun killBackground() {
    val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    ctx.packageManager.getInstalledApplications(0)
      .filter { it.packageName != ctx.packageName }
      .forEach { try { am.killBackgroundProcesses(it.packageName) } catch (_: Exception) {} }
  }

  private fun tryShutdown(): String {
    // A) Rooted / system build: real shutdown
    for (cmd in listOf("reboot -p", "svc power shutdown")) {
      try {
        val p = Runtime.getRuntime().exec(arrayOf("su", "-c", cmd))
        if (p.waitFor() == 0) return "shutdown_root"
      } catch (_: Exception) {}
    }
    // B) System-app privilege (only if Hikvision installs this APK as a system app)
    try {
      val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
      PowerManager::class.java
        .getMethod("shutdown", Boolean::class.javaPrimitiveType, String::class.java, Boolean::class.javaPrimitiveType)
        .invoke(pm, false, null, false)
      return "shutdown_system"
    } catch (_: Exception) {}
    // C) Fallback: lock screen
    if (dpm.isAdminActive(admin)) { dpm.lockNow(); return "screen_off_fallback" }
    throw IllegalStateException("Shutdown not permitted and device admin not granted")
  }
}
