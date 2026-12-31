package app.rekab.navbar

import androidx.core.view.WindowCompat
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** React Native colours the navigation bar once, when the app starts, and only by the phone's theme. */
class NavBarModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("NavBar")

    AsyncFunction("set") { dark: Boolean ->
      appContext.currentActivity?.window?.let {
        WindowCompat.getInsetsController(it, it.decorView).isAppearanceLightNavigationBars = !dark
        if (android.os.Build.VERSION.SDK_INT >= 30) {
          val now = { w: String -> android.util.Log.i("NAVBAR", "$w dark=$dark appearance=${it.insetsController?.systemBarsAppearance} ${appContext.currentActivity}") }
          now("at once")
          it.decorView.postDelayed({ now("later") }, 1500)
        }
      }
      Unit
    }.runOnQueue(Queues.MAIN)
  }
}
