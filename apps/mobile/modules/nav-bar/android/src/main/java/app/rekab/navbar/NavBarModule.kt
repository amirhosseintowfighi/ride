package app.rekab.navbar

import android.os.Build
import android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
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
        // WindowCompat alone only sets the old flag, and Android ignores that one as soon as
        // React Native has set the colour of the clock the new way
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          it.insetsController?.setSystemBarsAppearance(
            if (dark) 0 else APPEARANCE_LIGHT_NAVIGATION_BARS,
            APPEARANCE_LIGHT_NAVIGATION_BARS,
          )
        } else {
          WindowCompat.getInsetsController(it, it.decorView).isAppearanceLightNavigationBars = !dark
        }
      }
      Unit
    }.runOnQueue(Queues.MAIN)
  }
}
