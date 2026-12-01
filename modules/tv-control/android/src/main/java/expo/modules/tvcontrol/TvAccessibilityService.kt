package expo.modules.tvcontrol

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

class TvAccessibilityService : AccessibilityService() {

  companion object {
    @Volatile var instance: TvAccessibilityService? = null
    private val CLEAR_TEXTS = listOf(
      "clear all", "close all", "close all apps", "remove all", "clear", "全部清除", "一键清理"
    )
  }

  private val handler = Handler(Looper.getMainLooper())

  override fun onServiceConnected() { instance = this }
  override fun onUnbind(intent: android.content.Intent?): Boolean { instance = null; return super.onUnbind(intent) }
  override fun onAccessibilityEvent(e: AccessibilityEvent?) {}
  override fun onInterrupt() {}

  fun home(): Boolean = performGlobalAction(GLOBAL_ACTION_HOME)

  /** Opens Recents, taps "Clear all" if found, otherwise swipes cards away, then goes Home. */
  fun closeAllApps(done: (String) -> Unit) {
    if (!performGlobalAction(GLOBAL_ACTION_RECENTS)) { done("recents_unavailable"); return }
    handler.postDelayed({
      var result = "cleared_button"
      if (!clickClearAll()) {
        swipeAwayCards(6)
        result = "cleared_swipe"
      }
      handler.postDelayed({ performGlobalAction(GLOBAL_ACTION_HOME); done(result) }, 3000)
    }, 1000)
  }

  private fun clickClearAll(): Boolean {
    val root = rootInActiveWindow ?: return false
    val byId = collect(root) { n ->
      n.viewIdResourceName?.contains("clear_all", true) == true
    }
    val byText = collect(root) { n ->
      val t = (n.text ?: n.contentDescription)?.toString()?.trim()?.lowercase()
      t != null && CLEAR_TEXTS.contains(t)
    }
    for (n in byId + byText) {
      var cur: AccessibilityNodeInfo? = n
      while (cur != null) {
        if (cur.isClickable && cur.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return true
        cur = cur.parent
      }
    }
    return false
  }

  private fun collect(node: AccessibilityNodeInfo, pred: (AccessibilityNodeInfo) -> Boolean): List<AccessibilityNodeInfo> {
    val out = mutableListOf<AccessibilityNodeInfo>()
    if (pred(node)) out.add(node)
    for (i in 0 until node.childCount) node.getChild(i)?.let { out.addAll(collect(it, pred)) }
    return out
  }

  /** Fallback: swipe up repeatedly in the centre (dismisses cards on most Android Recents UIs). */
  private fun swipeAwayCards(times: Int) {
    val bounds = Rect(); rootInActiveWindow?.getBoundsInScreen(bounds)
    val w = if (bounds.width() > 0) bounds.width() else resources.displayMetrics.widthPixels
    val h = if (bounds.height() > 0) bounds.height() else resources.displayMetrics.heightPixels
    for (i in 0 until times) {
      handler.postDelayed({
        val p = Path().apply { moveTo(w / 2f, h * 0.65f); lineTo(w / 2f, h * 0.1f) }
        dispatchGesture(
          GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(p, 0, 200)).build(), null, null
        )
      }, i * 450L)
    }
  }
}
