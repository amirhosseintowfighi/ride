package app.rekab.filehash

import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.security.MessageDigest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Checks downloaded map packs. expo-file-system only offers MD5. */
class FileHashModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FileHash")

    AsyncFunction("sha256") Coroutine { path: String ->
      withContext(Dispatchers.IO) {
        val digest = MessageDigest.getInstance("SHA-256")
        File(path).inputStream().use { input ->
          val buffer = ByteArray(256 * 1024)
          while (true) {
            val n = input.read(buffer)
            if (n < 0) break
            digest.update(buffer, 0, n)
          }
        }
        digest.digest().joinToString("") { "%02x".format(java.util.Locale.ROOT, it) }
      }
    }
  }
}
