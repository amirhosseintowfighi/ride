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
      }
      Unit
    }.runOnQueue(Queues.MAIN)
  }
}
