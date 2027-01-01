import ExpoModulesCore
import Foundation
import UIKit
import Vision

#if canImport(FoundationModels)
import FoundationModels
#endif

struct GenerateOptionsRecord: Record {
  @Field var temperature: Double?
  @Field var maxTokens: Int?
  @Field var topK: Int?
}

public class DeviceAIModule: Module {
  private var referenceFeaturePrintCache: [String: VNFeaturePrintObservation] = [:]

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

    AsyncFunction("verifySpouseProfilePhoto") { (imageUri: String) async throws -> [String: Any] in
      guard let cgImage = self.loadCGImage(from: imageUri) else {
        throw NSError(
          domain: "DeviceAI",
          code: 2001,
          userInfo: [NSLocalizedDescriptionKey: "Could not decode the selected profile photo."]
        )
      }

      let faces = try self.detectFaces(in: cgImage)
      guard let primary = faces.max(by: { ($0.boundingBox.width * $0.boundingBox.height) < ($1.boundingBox.width * $1.boundingBox.height) }) else {
        return [
          "hasFace": false,
          "faceCount": 0,
          "qualityNote": "No clear face detected. Choose a well-lit front-facing photo of her.",
          "engine": "apple-vision"
        ]
      }

      if let cropped = self.cropFace(primary, in: cgImage),
         let featurePrint = try self.computeFeaturePrint(for: cropped) {
        self.referenceFeaturePrintCache[imageUri] = featurePrint
      }

      let note = faces.count == 1
        ? "Clear face locked in on-device via Apple Vision."
        : "Detected \(faces.count) faces — using the largest centered face. A solo close-up gives the best matches."

      return [
        "hasFace": true,
        "faceCount": faces.count,
        "qualityNote": note,
        "engine": "apple-vision"
      ]
    }

    AsyncFunction("matchFaceInPhoto") { (referenceUri: String, candidateUri: String, threshold: Double?) async throws -> [String: Any] in
      let refPrint: VNFeaturePrintObservation
      if let cached = self.referenceFeaturePrintCache[referenceUri] {
        refPrint = cached
      } else {
        guard let refImage = self.loadCGImage(from: referenceUri),
              let primary = try self.detectFaces(in: refImage).max(by: { ($0.boundingBox.width * $0.boundingBox.height) < ($1.boundingBox.width * $1.boundingBox.height) }),
              let cropped = self.cropFace(primary, in: refImage),
              let computed = try self.computeFeaturePrint(for: cropped) else {
          return [
            "matched": false,
            "confidence": 0,
            "faceCount": 0,
            "engine": "apple-vision"
          ]
        }
        self.referenceFeaturePrintCache[referenceUri] = computed
        refPrint = computed
      }

      guard let candImage = self.loadCGImage(from: candidateUri) else {
        return [
          "matched": false,
          "confidence": 0,
          "faceCount": 0,
          "engine": "apple-vision"
        ]
      }

      let candFaces = try self.detectFaces(in: candImage)
      if candFaces.isEmpty {
        return [
          "matched": false,
          "confidence": 0,
          "faceCount": 0,
          "engine": "apple-vision"
        ]
      }

      var bestConfidence = 0
      for face in candFaces {
        guard let cropped = self.cropFace(face, in: candImage),
              let candPrint = try self.computeFeaturePrint(for: cropped) else {
          continue
        }
        var distance: Float = 2.0
        try refPrint.computeDistance(&distance, to: candPrint)
        let score = Int(max(0, min(100, round((1.0 - (Double(distance) / 1.35)) * 100.0))))
        if score > bestConfidence {
          bestConfidence = score
        }
      }

      let minThreshold = Int(threshold ?? 58.0)
      return [
        "matched": bestConfidence >= minThreshold,
        "confidence": bestConfidence,
        "faceCount": candFaces.count,
        "engine": "apple-vision"
      ]
    }

    AsyncFunction("analyzePhotoScene") { (imageUri: String, contextHint: String?) async throws -> [String: Any] in
      guard let cgImage = self.loadCGImage(from: imageUri) else {
        throw NSError(
          domain: "DeviceAI",
          code: 2002,
          userInfo: [NSLocalizedDescriptionKey: "Could not decode photo for scene analysis."]
        )
      }

      let labels = try self.classifySceneLabels(in: cgImage)
      let faces = (try? self.detectFaces(in: cgImage)) ?? []
      let mood = faces.count >= 2 ? "together in a warm shared moment" : "candid and bright"

      var summary = ""
      var usedEngine = "apple-vision"

      #if canImport(FoundationModels)
      if #available(iOS 26.0, *), case .available = SystemLanguageModel.default.availability {
        let session = LanguageModelSession(
          instructions: "Turn on-device Vision photo labels into 1 concise, natural, concrete sentence describing a photo moment so a husband can reference it in a sweet text. Never invent facts beyond the tags."
        )
        let prompt = "Detected visual elements: \(labels.joined(separator: ", ")). Faces in photo: \(faces.count). Metadata hint: \(contextHint ?? "none"). Write 1 warm natural sentence describing what is in this photo:"
        if let response = try? await session.respond(to: prompt, options: GenerationOptions(temperature: 0.4, maximumResponseTokens: 80)) {
          let trimmed = response.content.trimmingCharacters(in: .whitespacesAndNewlines)
          if trimmed.count >= 16 {
            summary = trimmed
            usedEngine = "apple-vision+intelligence"
          }
        }
      }
      #endif

      if summary.isEmpty {
        let cleanTags = labels.prefix(4).map { $0.replacingOccurrences(of: "_", with: " ") }
        let sceneBits = cleanTags.isEmpty ? "a candid everyday moment" : cleanTags.joined(separator: ", ")
        let hintSuffix = (contextHint?.isEmpty == false) ? " (\(contextHint!))" : ""
        summary = "A \(mood) photo featuring \(sceneBits)\(hintSuffix)."
      }

      return [
        "summary": summary,
        "labels": labels,
        "mood": mood,
        "engine": usedEngine
      ]
    }

    AsyncFunction("shareTextWithImage") { (text: String, imageUri: String, channel: String, _: String?) async throws -> [String: Any] in
      guard let cgImage = self.loadCGImage(from: imageUri) else {
        throw NSError(
          domain: "DeviceAI",
          code: 2003,
          userInfo: [NSLocalizedDescriptionKey: "Could not load referenced photo for sharing."]
        )
      }
      let uiImage = UIImage(cgImage: cgImage)

      await MainActor.run {
        let controller = UIActivityViewController(
          activityItems: [text, uiImage],
          applicationActivities: nil
        )
        if let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
           let root = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController {
          var top = root
          while let presented = top.presentedViewController {
            top = presented
          }
          controller.popoverPresentationController?.sourceView = top.view
          top.present(controller, animated: true)
        }
      }

      return [
        "opened": true,
        "channel": channel,
        "copiedTextFallback": false
      ]
    }
  }

  private func loadCGImage(from uriString: String) -> CGImage? {
    let url: URL
    if let parsed = URL(string: uriString),
       parsed.isFileURL || parsed.scheme == "http" || parsed.scheme == "https" {
      url = parsed
    } else {
      url = URL(fileURLWithPath: uriString)
    }
    guard let data = try? Data(contentsOf: url),
          let image = UIImage(data: data) else {
      return nil
    }
    return image.cgImage
  }

  private func detectFaces(in cgImage: CGImage) throws -> [VNFaceObservation] {
    let request = VNDetectFaceRectanglesRequest()
    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    try handler.perform([request])
    return request.results ?? []
  }

  private func cropFace(_ face: VNFaceObservation, in cgImage: CGImage) -> CGImage? {
    let w = CGFloat(cgImage.width)
    let h = CGFloat(cgImage.height)
    let box = face.boundingBox
    let rect = CGRect(
      x: max(0, (box.origin.x - box.size.width * 0.1) * w),
      y: max(0, (1.0 - box.origin.y - box.size.height * 1.1) * h),
      width: min(w, box.size.width * 1.2 * w),
      height: min(h, box.size.height * 1.2 * h)
    ).integral
    return cgImage.cropping(to: rect)
  }

  private func computeFeaturePrint(for cgImage: CGImage) throws -> VNFeaturePrintObservation? {
    let request = VNGenerateImageFeaturePrintRequest()
    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    try handler.perform([request])
    return request.results?.first as? VNFeaturePrintObservation
  }

  private func classifySceneLabels(in cgImage: CGImage) throws -> [String] {
    let request = VNClassifyImageRequest()
    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    try handler.perform([request])
    let results = request.results ?? []
    return results
      .filter { $0.confidence >= 0.28 }
      .prefix(6)
      .map { $0.identifier.replacingOccurrences(of: "_", with: " ") }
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
          "reason": "Apple Foundation Model & Vision are ready on your Neural Engine.",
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
