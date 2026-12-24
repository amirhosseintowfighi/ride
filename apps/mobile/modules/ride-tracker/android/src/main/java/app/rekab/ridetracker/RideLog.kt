package app.rekab.ridetracker

import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile

/** One line per event, see packages/ride/src/log.ts. */
internal object RideLog {
  private const val MAX_READ = 4 * 1024 * 1024

  @Synchronized
  fun append(path: String, line: String) {
    val file = File(path)
    file.parentFile?.mkdirs()
    // opened for every line: once a second is cheap, and nothing is lost when the process dies
    FileOutputStream(file, true).use { it.write((line + "\n").toByteArray(Charsets.US_ASCII)) }
  }

  @Synchronized
  fun read(path: String, offset: Long): Pair<String, Long> {
    val file = File(path)
    if (!file.exists() || file.length() <= offset) return Pair("", offset)
    RandomAccessFile(file, "r").use {
      it.seek(offset)
      val bytes = ByteArray(minOf(file.length() - offset, MAX_READ.toLong()).toInt())
      it.readFully(bytes)
      return Pair(String(bytes, Charsets.US_ASCII), offset + bytes.size)
    }
  }
}
