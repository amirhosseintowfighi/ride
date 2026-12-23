import CryptoKit
import ExpoModulesCore

/// Checks downloaded map packs. expo-file-system only offers MD5.
public class FileHashModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FileHash")

    AsyncFunction("sha256") { (path: String) -> String in
      let handle = try FileHandle(forReadingFrom: URL(fileURLWithPath: path))
      defer { try? handle.close() }
      var hasher = SHA256()
      while let chunk = try handle.read(upToCount: 256 * 1024), !chunk.isEmpty {
        hasher.update(data: chunk)
      }
      return hasher.finalize().map { String(format: "%02x", $0) }.joined()
    }
  }
}
