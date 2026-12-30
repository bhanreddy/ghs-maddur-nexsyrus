import ExpoModulesCore
import DeviceCheck
import CryptoKit

public class SmartQrIntegrityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SmartQrIntegrity")
    AsyncFunction("prepare") { (_: String) async throws -> String in
      let service = DCAppAttestService.shared
      guard service.isSupported else { throw NSError(domain: "SmartQR", code: 1) }
      let key = "smartqr.attested.id"
      if let id = UserDefaults.standard.string(forKey: key) { return id }
      let id = try await service.generateKey()
      UserDefaults.standard.set(id, forKey: key)
      return id
    }
    AsyncFunction("evidence") { (id: String, body: String, enrol: Bool) async throws -> [String:String] in
      let service = DCAppAttestService.shared
      let hash = Data(SHA256.hash(data: Data(body.utf8)))
      if enrol {
        let bytes = try await service.attestKey(id, clientDataHash: hash)
        return ["attestation": bytes.base64EncodedString()]
      }
      let bytes = try await service.generateAssertion(id, clientDataHash: hash)
      return ["assertion": bytes.base64EncodedString()]
    }
  }
}
