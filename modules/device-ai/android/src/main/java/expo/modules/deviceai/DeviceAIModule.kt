package expo.modules.deviceai

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Rect
import android.net.Uri
import android.provider.Telephony
import androidx.core.content.FileProvider
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.GenerativeModel
import com.google.mlkit.genai.prompt.ImagePart
import com.google.mlkit.genai.prompt.TextPart
import com.google.mlkit.genai.prompt.generateContentRequest
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetectorOptions
import com.google.mlkit.vision.face.FaceLandmark
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.io.InputStream
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

class GenerateOptionsRecord : Record {
  @Field var temperature: Double? = null
  @Field var maxTokens: Int? = null
  @Field var topK: Int? = null
}

private data class FaceSignature(
  val appearanceVector: FloatArray,
  val geometryVector: FloatArray,
  val smilingProbability: Float?
)

class DeviceAIModule : Module() {
  private val moduleScope = CoroutineScope(Dispatchers.IO + SupervisorJob())
  private val generativeModel: GenerativeModel by lazy { Generation.getClient() }
  private val referenceFaceCache = ConcurrentHashMap<String, FaceSignature>()

  private val faceDetector by lazy {
    val options = FaceDetectorOptions.Builder()
      .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE)
      .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_ALL)
      .setClassificationMode(FaceDetectorOptions.CLASSIFICATION_MODE_ALL)
      .setMinFaceSize(0.08f)
      .build()
    FaceDetection.getClient(options)
  }

  private val imageLabeler by lazy {
    val options = ImageLabelerOptions.Builder()
      .setConfidenceThreshold(0.55f)
      .build()
    ImageLabeling.getClient(options)
  }

  override fun definition() = ModuleDefinition {
    Name("DeviceAI")

    Events("onDownloadProgress")

    OnDestroy {
      referenceFaceCache.clear()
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
              "reason" to "Gemini Nano is installed and ready on-device via Android AICore (text + multimodal photo analysis).",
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

    AsyncFunction("verifySpouseProfilePhoto") { imageUri: String, promise: Promise ->
      moduleScope.launch {
        try {
          val ctx = appContext.reactContext
            ?: throw IllegalStateException("Android context is unavailable.")
          val bitmap = loadScaledBitmap(ctx, imageUri, 768)
            ?: throw IllegalArgumentException("Could not decode the selected profile photo.")

          // Persist outside temporary cache so Android never purges the reference photo
          val persistedFile = File(ctx.filesDir, "spouse_profile_${System.currentTimeMillis()}.jpg")
          ctx.filesDir.listFiles { f -> f.name.startsWith("spouse_profile_") && f.name.endsWith(".jpg") }
            ?.forEach { old -> if (old.absolutePath != persistedFile.absolutePath) old.delete() }
          persistedFile.outputStream().use { out ->
            bitmap.compress(Bitmap.CompressFormat.JPEG, 92, out)
          }
          val persistedUri = Uri.fromFile(persistedFile).toString()

          val faces = faceDetector.process(InputImage.fromBitmap(bitmap, 0)).await()

          if (faces.isEmpty()) {
            bitmap.recycle()
            promise.resolve(
              mapOf(
                "hasFace" to false,
                "faceCount" to 0,
                "qualityNote" to "No clear face detected. Choose a well-lit front-facing photo of her.",
                "engine" to "android-mlkit-face",
                "persistedUri" to persistedUri
              )
            )
            return@launch
          }

          val primary = selectPrimaryFace(faces)
          val sig = buildFaceSignature(bitmap, primary)
          referenceFaceCache[imageUri] = sig
          referenceFaceCache[persistedUri] = sig
          bitmap.recycle()

          val note = if (faces.size == 1) {
            "Clear face locked in on-device for album scanning."
          } else {
            "Detected ${faces.size} faces — using the largest centered face. A solo close-up gives the best matches."
          }

          promise.resolve(
            mapOf(
              "hasFace" to true,
              "faceCount" to faces.size,
              "qualityNote" to note,
              "engine" to "android-mlkit-face",
              "persistedUri" to persistedUri
            )
          )
        } catch (e: Exception) {
          promise.reject("E_PROFILE_PHOTO", e.localizedMessage ?: "Failed to inspect profile photo.", e)
        }
      }
    }

    AsyncFunction("matchFaceInPhoto") { referenceUri: String, candidateUri: String, threshold: Double?, promise: Promise ->
      moduleScope.launch {
        try {
          val ctx = appContext.reactContext
            ?: throw IllegalStateException("Android context is unavailable.")
          val refSignature = referenceFaceCache[referenceUri] ?: run {
            val refBmp = loadScaledBitmap(ctx, referenceUri, 768)
              ?: throw IllegalArgumentException("Unable to load spouse profile photo.")
            val refFaces = faceDetector.process(InputImage.fromBitmap(refBmp, 0)).await()
            if (refFaces.isEmpty()) {
              refBmp.recycle()
              promise.resolve(
                mapOf(
                  "matched" to false,
                  "confidence" to 0,
                  "faceCount" to 0,
                  "engine" to "android-mlkit-face"
                )
              )
              return@launch
            }
            val built = buildFaceSignature(refBmp, selectPrimaryFace(refFaces))
            refBmp.recycle()
            referenceFaceCache[referenceUri] = built
            built
          }

          val candBmp = loadScaledBitmap(ctx, candidateUri, 768)
          if (candBmp == null) {
            promise.resolve(
              mapOf(
                "matched" to false,
                "confidence" to 0,
                "faceCount" to 0,
                "engine" to "android-mlkit-face"
              )
            )
            return@launch
          }

          val candFaces = faceDetector.process(InputImage.fromBitmap(candBmp, 0)).await()
          if (candFaces.isEmpty()) {
            candBmp.recycle()
            promise.resolve(
              mapOf(
                "matched" to false,
                "confidence" to 0,
                "faceCount" to 0,
                "engine" to "android-mlkit-face"
              )
            )
            return@launch
          }

          var bestScore = 0
          var bestSmile: Float? = null
          for (face in candFaces) {
            val candSig = buildFaceSignature(candBmp, face)
            val sim = compareSignatures(refSignature, candSig)
            if (sim > bestScore) {
              bestScore = sim
              bestSmile = candSig.smilingProbability
            }
          }
          candBmp.recycle()

          val minThreshold = (threshold ?: 62.0).roundToInt().coerceIn(30, 95)
          val result = mutableMapOf<String, Any>(
            "matched" to (bestScore >= minThreshold),
            "confidence" to bestScore,
            "faceCount" to candFaces.size,
            "engine" to "android-mlkit-face"
          )
          if (bestSmile != null) {
            result["smilingProbability"] = bestSmile.toDouble()
          }
          promise.resolve(result)
        } catch (e: Exception) {
          promise.reject("E_FACE_MATCH", e.localizedMessage ?: "Failed to compare faces.", e)
        }
      }
    }

    AsyncFunction("analyzePhotoScene") { imageUri: String, contextHint: String?, promise: Promise ->
      moduleScope.launch {
        try {
          val ctx = appContext.reactContext
            ?: throw IllegalStateException("Android context is unavailable.")
          val bitmap = loadScaledBitmap(ctx, imageUri, 512)
            ?: throw IllegalArgumentException("Could not decode photo for scene analysis.")

          val inputImage = InputImage.fromBitmap(bitmap, 0)
          val rawLabels = try {
            imageLabeler.process(inputImage).await()
              .sortedByDescending { it.confidence }
              .map { it.text }
              .distinct()
              .take(6)
          } catch (_: Exception) {
            emptyList()
          }

          val faces = try {
            faceDetector.process(inputImage).await()
          } catch (_: Exception) {
            emptyList()
          }
          val avgSmile = faces.mapNotNull { it.smilingProbability }.average()
          val mood = when {
            faces.isNotEmpty() && !avgSmile.isNaN() && avgSmile >= 0.65 -> "joyful and smiling"
            faces.size >= 2 -> "together in a warm shared moment"
            else -> "candid and relaxed"
          }

          // Prefer Gemini Nano Multimodal (ImagePart) when available on-device
          var summary = ""
          var usedEngine = "android-mlkit-vision"

          try {
            if (generativeModel.checkStatus() == FeatureStatus.AVAILABLE) {
              val prompt = buildString {
                append("Look closely at this personal photo that includes the user's wife. ")
                append("In 1 to 2 warm, concrete sentences, describe what is visible in the photo ")
                append("(setting, activity, objects, outfits, lighting, and mood) so a husband can naturally reference this moment in a sweet text message. ")
                append("Do not invent names or facts you cannot see. Output only the short description.")
                if (!contextHint.isNullOrBlank()) {
                  append("\nPhoto metadata hint: ")
                  append(contextHint.trim())
                }
              }
              val req = generateContentRequest(ImagePart(bitmap), TextPart(prompt)) {
                temperature = 0.4f
                topK = 24
                maxOutputTokens = 110
              }
              val response = generativeModel.generateContent(req)
              val text = response.candidates.firstOrNull()?.text?.trim().orEmpty()
              if (text.length >= 16) {
                summary = text
                usedEngine = "gemini-nano-multimodal"
              }
            }
          } catch (_: Exception) {
            // Fall through to on-device ML Kit label synthesis
          }

          // Persist a lightweight thumbnail in app filesDir so picked Google Photos stay visible
          val thumbFile = File(
            ctx.filesDir,
            "photo_mem_${System.currentTimeMillis()}_${abs(imageUri.hashCode())}.jpg"
          )
          val thumbnailUri = try {
            thumbFile.outputStream().use { out ->
              bitmap.compress(Bitmap.CompressFormat.JPEG, 82, out)
            }
            Uri.fromFile(thumbFile).toString()
          } catch (_: Exception) {
            imageUri
          }

          bitmap.recycle()

          if (summary.isBlank()) {
            val cleanTags = rawLabels.filterNot {
              it.equals("Smile", ignoreCase = true) ||
                it.equals("Face", ignoreCase = true) ||
                it.equals("Person", ignoreCase = true)
            }.take(4)

            val sceneBits = if (cleanTags.isNotEmpty()) {
              cleanTags.joinToString(", ").lowercase()
            } else {
              "a candid everyday moment"
            }
            val hintSuffix = if (!contextHint.isNullOrBlank()) " (${contextHint.trim()})" else ""
            summary = "A $mood photo featuring $sceneBits$hintSuffix."
          }

          promise.resolve(
            mapOf(
              "summary" to summary,
              "labels" to rawLabels,
              "mood" to mood,
              "engine" to usedEngine,
              "thumbnailUri" to thumbnailUri
            )
          )
        } catch (e: Exception) {
          promise.reject("E_PHOTO_ANALYZE", e.localizedMessage ?: "Failed to analyze photo.", e)
        }
      }
    }

    AsyncFunction("shareTextWithImage") { text: String, imageUri: String, channel: String, phoneNumber: String?, promise: Promise ->
      moduleScope.launch {
        try {
          val ctx = appContext.reactContext
            ?: throw IllegalStateException("Android context is unavailable.")
          val bitmap = loadScaledBitmap(ctx, imageUri, 1440)
            ?: throw IllegalArgumentException("Could not load referenced photo for sharing.")

          val shareFile = File(ctx.cacheDir, "dearly_share_${System.currentTimeMillis()}.jpg")
          ctx.cacheDir.listFiles { f -> f.name.startsWith("dearly_share_") && f.name.endsWith(".jpg") }
            ?.forEach { old -> if (old.absolutePath != shareFile.absolutePath) old.delete() }

          shareFile.outputStream().use { out ->
            bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)
          }
          bitmap.recycle()

          val authority = "${ctx.packageName}.dearly.fileprovider"
          val contentUri = FileProvider.getUriForFile(ctx, authority, shareFile)

          val baseIntent = Intent(Intent.ACTION_SEND).apply {
            type = "image/jpeg"
            putExtra(Intent.EXTRA_STREAM, contentUri)
            putExtra(Intent.EXTRA_TEXT, text)
            putExtra("sms_body", text)
            if (!phoneNumber.isNullOrBlank()) {
              putExtra("address", phoneNumber.trim())
            }
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }

          val activity = appContext.currentActivity
          val pm = ctx.packageManager

          var launched = false
          val targetPackage: String? = when (channel.lowercase()) {
            "whatsapp" -> "com.whatsapp"
            "sms" -> Telephony.Sms.getDefaultSmsPackage(ctx)
            else -> null
          }

          if (!targetPackage.isNullOrBlank()) {
            val targeted = Intent(baseIntent).apply { setPackage(targetPackage) }
            if (targeted.resolveActivity(pm) != null) {
              ctx.grantUriPermission(
                targetPackage,
                contentUri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION
              )
              if (activity != null) {
                targeted.removeFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                activity.startActivity(targeted)
              } else {
                ctx.startActivity(targeted)
              }
              launched = true
            }
          }

          if (!launched) {
            val chooser = Intent.createChooser(baseIntent, "Send photo & note").apply {
              addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
              if (activity == null) {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
              }
            }
            if (activity != null) {
              activity.startActivity(chooser)
            } else {
              ctx.startActivity(chooser)
            }
          }

          promise.resolve(
            mapOf(
              "opened" to true,
              "channel" to channel,
              "copiedTextFallback" to false
            )
          )
        } catch (e: Exception) {
          promise.reject("E_SHARE_IMAGE", e.localizedMessage ?: "Failed to attach photo to message.", e)
        }
      }
    }
  }

  private fun selectPrimaryFace(faces: List<Face>): Face {
    return faces.maxByOrNull { it.boundingBox.width() * it.boundingBox.height() } ?: faces.first()
  }

  private fun loadScaledBitmap(context: Context, uriString: String, maxDim: Int): Bitmap? {
    val uri = Uri.parse(uriString)
    val openStream: () -> InputStream? = {
      when (uri.scheme?.lowercase()) {
        "content", "android.resource" -> context.contentResolver.openInputStream(uri)
        "http", "https" -> {
          val conn = java.net.URL(uriString).openConnection() as java.net.HttpURLConnection
          conn.connectTimeout = 15000
          conn.readTimeout = 20000
          conn.instanceFollowRedirects = true
          conn.setRequestProperty("User-Agent", "DearlyApp/1.2 (Android)")
          conn.inputStream
        }
        else -> {
          val path = if (uri.scheme == "file") (uri.path ?: uriString) else uriString
          val file = File(path)
          if (file.exists()) file.inputStream() else null
        }
      }
    }

    val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    val boundsStream = openStream() ?: return null
    boundsStream.use { BitmapFactory.decodeStream(it, null, boundsOpts) }
    val srcW = boundsOpts.outWidth
    val srcH = boundsOpts.outHeight
    if (srcW <= 0 || srcH <= 0) return null

    var sampleSize = 1
    while (max(srcW / sampleSize, srcH / sampleSize) > maxDim * 2) {
      sampleSize *= 2
    }

    val decodeOpts = BitmapFactory.Options().apply {
      inSampleSize = sampleSize
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    val decodeStream = openStream() ?: return null
    val decoded = decodeStream.use { BitmapFactory.decodeStream(it, null, decodeOpts) } ?: return null

    val scale = maxDim.toFloat() / max(decoded.width, decoded.height).toFloat()
    return if (scale < 1f) {
      val scaled = Bitmap.createScaledBitmap(
        decoded,
        max(1, (decoded.width * scale).roundToInt()),
        max(1, (decoded.height * scale).roundToInt()),
        true
      )
      if (scaled != decoded) decoded.recycle()
      scaled
    } else {
      decoded
    }
  }

  private fun buildFaceSignature(bitmap: Bitmap, face: Face): FaceSignature {
    val box = face.boundingBox
    val padX = (box.width() * 0.08f).roundToInt()
    val padY = (box.height() * 0.08f).roundToInt()
    val left = max(0, box.left - padX)
    val top = max(0, box.top - padY)
    val right = min(bitmap.width, box.right + padX)
    val bottom = min(bitmap.height, box.bottom + padY)
    val cropW = max(1, right - left)
    val cropH = max(1, bottom - top)

    val cropped = Bitmap.createBitmap(bitmap, left, top, cropW, cropH)
    val grid = Bitmap.createScaledBitmap(cropped, 10, 10, true)
    if (cropped != bitmap) cropped.recycle()

    // 10x10 normalized luminance + chrominance descriptor (mean-centered for lighting invariance)
    val rawLuma = FloatArray(100)
    val rawChroma = FloatArray(100)
    var lumaSum = 0f
    var chromaSum = 0f

    for (y in 0 until 10) {
      for (x in 0 until 10) {
        val px = grid.getPixel(x, y)
        val r = Color.red(px) / 255f
        val g = Color.green(px) / 255f
        val b = Color.blue(px) / 255f
        val idx = y * 10 + x
        val luma = 0.299f * r + 0.587f * g + 0.114f * b
        val chroma = (r - b) * 0.5f + (r - g) * 0.5f
        rawLuma[idx] = luma
        rawChroma[idx] = chroma
        lumaSum += luma
        chromaSum += chroma
      }
    }
    grid.recycle()

    val lumaMean = lumaSum / 100f
    val chromaMean = chromaSum / 100f
    val appearance = FloatArray(200)
    for (i in 0 until 100) {
      appearance[i] = rawLuma[i] - lumaMean
      appearance[100 + i] = (rawChroma[i] - chromaMean) * 0.65f
    }
    normalizeInPlace(appearance)

    // Geometric facial landmark proportions relative to inter-ocular distance
    val geom = extractGeometryVector(face, box)
    return FaceSignature(appearance, geom, face.smilingProbability)
  }

  private fun extractGeometryVector(face: Face, box: Rect): FloatArray {
    val leftEye = face.getLandmark(FaceLandmark.LEFT_EYE)?.position
    val rightEye = face.getLandmark(FaceLandmark.RIGHT_EYE)?.position
    val nose = face.getLandmark(FaceLandmark.NOSE_BASE)?.position
    val mouthLeft = face.getLandmark(FaceLandmark.MOUTH_LEFT)?.position
    val mouthRight = face.getLandmark(FaceLandmark.MOUTH_RIGHT)?.position
    val mouthBottom = face.getLandmark(FaceLandmark.MOUTH_BOTTOM)?.position
    val leftCheek = face.getLandmark(FaceLandmark.LEFT_CHEEK)?.position
    val rightCheek = face.getLandmark(FaceLandmark.RIGHT_CHEEK)?.position

    val eyeDist = if (leftEye != null && rightEye != null) {
      max(1f, hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y))
    } else {
      max(1f, box.width() * 0.36f)
    }

    val eyeMidX = if (leftEye != null && rightEye != null) (leftEye.x + rightEye.x) / 2f else box.exactCenterX()
    val eyeMidY = if (leftEye != null && rightEye != null) (leftEye.y + rightEye.y) / 2f else box.top + box.height() * 0.38f

    val noseDist = if (nose != null) hypot(nose.x - eyeMidX, nose.y - eyeMidY) / eyeDist else 0.72f
    val mouthW = if (mouthLeft != null && mouthRight != null) {
      hypot(mouthRight.x - mouthLeft.x, mouthRight.y - mouthLeft.y) / eyeDist
    } else {
      0.88f
    }
    val mouthDrop = if (mouthBottom != null) (mouthBottom.y - eyeMidY) / eyeDist else 1.25f
    val noseToMouth = if (nose != null && mouthBottom != null) abs(mouthBottom.y - nose.y) / eyeDist else 0.52f
    val cheekSpan = if (leftCheek != null && rightCheek != null) {
      hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y) / eyeDist
    } else {
      1.32f
    }
    val aspect = box.width().toFloat() / max(1f, box.height().toFloat())

    return floatArrayOf(noseDist, mouthW, mouthDrop, noseToMouth, cheekSpan, aspect)
  }

  private fun normalizeInPlace(vec: FloatArray) {
    var sumSq = 0f
    for (v in vec) sumSq += v * v
    val norm = sqrt(sumSq)
    if (norm > 1e-6f) {
      for (i in vec.indices) vec[i] /= norm
    }
  }

  private fun compareSignatures(a: FaceSignature, b: FaceSignature): Int {
    var dot = 0f
    for (i in a.appearanceVector.indices) {
      dot += a.appearanceVector[i] * b.appearanceVector[i]
    }
    // Map cosine similarity [-1, 1] -> [0, 1]
    val appearanceScore = ((dot + 1f) / 2f).coerceIn(0f, 1f)

    // Geometric similarity via L1 distance on facial landmark ratios
    var diffSum = 0f
    for (i in a.geometryVector.indices) {
      diffSum += abs(a.geometryVector[i] - b.geometryVector[i])
    }
    val avgDiff = diffSum / a.geometryVector.size
    val geometryScore = (1f - (avgDiff / 0.45f)).coerceIn(0f, 1f)

    val combined = appearanceScore * 0.55f + geometryScore * 0.45f
    return (combined * 100f).roundToInt().coerceIn(0, 100)
  }
}
