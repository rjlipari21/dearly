import ExpoModulesCore
import Foundation

#if canImport(FoundationModels)
import FoundationModels
#endif

struct GenerateOptionsRecord: Record {
  @Field var temperature: Double?
  @Field var maxTokens: Int?
  @Field var topK: Int?
}

public class DeviceAIModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DeviceAI")

    Events("onDownloadProgress")

    AsyncFunction("getStatus") { () -> [String: Any] in
      return self.resolveAvailabilityStatus()
    }

    AsyncFunction("warmup") { () async -> Bool in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let model = SystemLanguageModel.default
        guard case .available = model.availability else {
          return false
        }
        let session = LanguageModelSession(
          instructions: "You write short, heartfelt, natural text messages."
        )
        session.prewarm()
        return true
      }
      #endif
      return false
    }

    AsyncFunction("downloadModel") { () -> [String: Any] in
      return [
        "started": false,
        "completed": false,
        "message": "Apple Intelligence models are managed automatically in iOS Settings > Apple Intelligence & Siri."
      ]
    }

    AsyncFunction("generateText") { (systemPrompt: String, userPrompt: String, options: GenerateOptionsRecord?) async throws -> [String: Any] in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let model = SystemLanguageModel.default
        guard case .available = model.availability else {
          throw NSError(
            domain: "DeviceAI",
            code: 1001,
            userInfo: [NSLocalizedDescriptionKey: "Apple Intelligence on-device model is currently unavailable."]
          )
        }

        let start = Date()
        let session = LanguageModelSession(instructions: systemPrompt)
        let temperature = options?.temperature ?? 0.9
        let maxTokens = options?.maxTokens ?? 180

        let generationOptions = GenerationOptions(
          temperature: temperature,
          maximumResponseTokens: maxTokens
        )

        let response = try await session.respond(
          to: userPrompt,
          options: generationOptions
        )

        let latencyMs = Int(Date().timeIntervalSince(start) * 1000)
        return [
          "text": response.content.trimmingCharacters(in: .whitespacesAndNewlines),
          "engine": "apple-intelligence",
          "latencyMs": latencyMs
        ]
      }
      #endif

      throw NSError(
        domain: "DeviceAI",
        code: 1000,
        userInfo: [NSLocalizedDescriptionKey: "Apple Foundation Models requires iOS 26.0 or later with Apple Intelligence enabled."]
      )
    }
  }

  private func resolveAvailabilityStatus() -> [String: Any] {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      switch SystemLanguageModel.default.availability {
      case .available:
        return [
          "available": true,
          "engine": "apple-intelligence",
          "engineName": "Apple Intelligence (On-Device)",
          "status": "available",
          "reason": "Apple Foundation Model is ready on your Neural Engine.",
          "supportsDownload": false
        ]
      case .unavailable(let reason):
        switch reason {
        case .appleIntelligenceNotEnabled:
          return [
            "available": false,
            "engine": "apple-intelligence",
            "engineName": "Apple Intelligence",
            "status": "not_enabled",
            "reason": "Turn on Apple Intelligence in iOS Settings > Apple Intelligence & Siri.",
            "supportsDownload": false
          ]
        case .deviceNotEligible:
          return [
            "available": false,
            "engine": "apple-intelligence",
            "engineName": "Apple Intelligence",
            "status": "not_eligible",
            "reason": "This device does not support Apple Intelligence hardware (requires A17 Pro or M-series chip).",
            "supportsDownload": false
          ]
        case .modelNotReady:
          return [
            "available": false,
            "engine": "apple-intelligence",
            "engineName": "Apple Intelligence",
            "status": "downloading",
            "reason": "Apple Intelligence on-device model is downloading or initializing in the background.",
            "supportsDownload": false
          ]
        @unknown default:
          return [
            "available": false,
            "engine": "apple-intelligence",
            "engineName": "Apple Intelligence",
            "status": "unavailable",
            "reason": "Apple Intelligence is temporarily unavailable.",
            "supportsDownload": false
          ]
        }
      }
    }
    #endif

    return [
      "available": false,
      "engine": "apple-intelligence",
      "engineName": "Apple Intelligence",
      "status": "unsupported_os",
      "reason": "Apple Foundation Models requires iOS 26.0 or later.",
      "supportsDownload": false
    ]
  }
}
