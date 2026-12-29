package expo.modules.deviceai

import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.GenerativeModel
import com.google.mlkit.genai.prompt.TextPart
import com.google.mlkit.genai.prompt.generateContentRequest
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class GenerateOptionsRecord : Record {
  @Field var temperature: Double? = null
  @Field var maxTokens: Int? = null
  @Field var topK: Int? = null
}

class DeviceAIModule : Module() {
  private val moduleScope = CoroutineScope(Dispatchers.IO + SupervisorJob())
  private val generativeModel: GenerativeModel by lazy { Generation.getClient() }

  override fun definition() = ModuleDefinition {
    Name("DeviceAI")

    Events("onDownloadProgress")

    OnDestroy {
      moduleScope.cancel()
    }

    AsyncFunction("getStatus") { promise: Promise ->
      moduleScope.launch {
        try {
          val featureStatus = generativeModel.checkStatus()
          val payload = when (featureStatus) {
            FeatureStatus.AVAILABLE -> mapOf(
              "available" to true,
              "engine" to "gemini-nano",
              "engineName" to "Gemini Nano (Android AICore)",
              "status" to "available",
              "reason" to "Gemini Nano is installed and ready on-device via Android AICore.",
              "supportsDownload" to false
            )
            FeatureStatus.DOWNLOADABLE -> mapOf(
              "available" to false,
              "engine" to "gemini-nano",
              "engineName" to "Gemini Nano (Android AICore)",
              "status" to "downloadable",
              "reason" to "Gemini Nano is supported on this device and ready to download via AICore.",
              "supportsDownload" to true
            )
            FeatureStatus.DOWNLOADING -> mapOf(
              "available" to false,
              "engine" to "gemini-nano",
              "engineName" to "Gemini Nano (Android AICore)",
              "status" to "downloading",
              "reason" to "Gemini Nano is currently downloading on-device.",
              "supportsDownload" to false
            )
            else -> mapOf(
              "available" to false,
              "engine" to "gemini-nano",
              "engineName" to "Gemini Nano",
              "status" to "not_eligible",
              "reason" to "This Android device does not support Gemini Nano via AICore (or has an unlocked bootloader).",
              "supportsDownload" to false
            )
          }
          promise.resolve(payload)
        } catch (e: Exception) {
          promise.resolve(
            mapOf(
              "available" to false,
              "engine" to "gemini-nano",
              "engineName" to "Gemini Nano",
              "status" to "unavailable",
              "reason" to (e.localizedMessage ?: "Unable to reach Android AICore service."),
              "supportsDownload" to false
            )
          )
        }
      }
    }

    AsyncFunction("warmup") { promise: Promise ->
      moduleScope.launch {
        try {
          if (generativeModel.checkStatus() == FeatureStatus.AVAILABLE) {
            generativeModel.warmup()
            promise.resolve(true)
          } else {
            promise.resolve(false)
          }
        } catch (_: Exception) {
          promise.resolve(false)
        }
      }
    }

    AsyncFunction("downloadModel") { promise: Promise ->
      moduleScope.launch {
        try {
          val status = generativeModel.checkStatus()
          if (status == FeatureStatus.AVAILABLE) {
            promise.resolve(
              mapOf(
                "started" to false,
                "completed" to true,
                "message" to "Gemini Nano is already downloaded and ready."
              )
            )
            return@launch
          }
          if (status != FeatureStatus.DOWNLOADABLE) {
            promise.resolve(
              mapOf(
                "started" to false,
                "completed" to false,
                "message" to "Gemini Nano cannot be downloaded on this device right now."
              )
            )
            return@launch
          }

          var totalBytes = 0L
          var completed = false
          var failureMessage: String? = null

          generativeModel.download().collect { downloadStatus ->
            when (downloadStatus) {
              is DownloadStatus.DownloadStarted -> {
                sendEvent(
                  "onDownloadProgress",
                  mapOf("state" to "started", "bytesDownloaded" to 0L)
                )
              }
              is DownloadStatus.DownloadProgress -> {
                totalBytes = downloadStatus.totalBytesDownloaded
                sendEvent(
                  "onDownloadProgress",
                  mapOf("state" to "progress", "bytesDownloaded" to totalBytes)
                )
              }
              DownloadStatus.DownloadCompleted -> {
                completed = true
                sendEvent(
                  "onDownloadProgress",
                  mapOf("state" to "completed", "bytesDownloaded" to totalBytes)
                )
              }
              is DownloadStatus.DownloadFailed -> {
                failureMessage = downloadStatus.e.localizedMessage ?: "Download failed."
                sendEvent(
                  "onDownloadProgress",
                  mapOf(
                    "state" to "failed",
                    "bytesDownloaded" to totalBytes,
                    "error" to (failureMessage ?: "Download failed.")
                  )
                )
              }
            }
          }

          promise.resolve(
            mapOf(
              "started" to true,
              "completed" to completed,
              "bytesDownloaded" to totalBytes,
              "message" to (
                failureMessage
                  ?: if (completed) "Gemini Nano downloaded and ready!" else "Download interrupted."
              )
            )
          )
        } catch (e: Exception) {
          promise.reject("E_DOWNLOAD_FAILED", e.localizedMessage ?: "Failed to download Gemini Nano.", e)
        }
      }
    }

    AsyncFunction("generateText") { systemPrompt: String, userPrompt: String, options: GenerateOptionsRecord?, promise: Promise ->
      moduleScope.launch {
        try {
          if (generativeModel.checkStatus() != FeatureStatus.AVAILABLE) {
            promise.reject(
              "E_UNAVAILABLE",
              "Gemini Nano is not available on this device yet.",
              null
            )
            return@launch
          }

          val start = System.currentTimeMillis()
          val combinedPrompt = buildString {
            if (systemPrompt.isNotBlank()) {
              append(systemPrompt.trim())
              append("\n\n")
            }
            append(userPrompt.trim())
          }

          val request = generateContentRequest(TextPart(combinedPrompt)) {
            temperature = (options?.temperature ?: 0.9).toFloat().coerceIn(0.0f, 1.0f)
            topK = (options?.topK ?: 40).coerceIn(1, 100)
            maxOutputTokens = (options?.maxTokens ?: 180).coerceIn(32, 512)
          }

          val response = generativeModel.generateContent(request)
          val outputText = response.candidates.firstOrNull()?.text?.trim().orEmpty()
          val latencyMs = (System.currentTimeMillis() - start).toInt()

          if (outputText.isEmpty()) {
            promise.reject("E_EMPTY_OUTPUT", "Gemini Nano returned an empty response.", null)
            return@launch
          }

          promise.resolve(
            mapOf(
              "text" to outputText,
              "engine" to "gemini-nano",
              "latencyMs" to latencyMs
            )
          )
        } catch (e: Exception) {
          promise.reject("E_GENERATION_FAILED", e.localizedMessage ?: "Gemini Nano generation failed.", e)
        }
      }
    }
  }
}
