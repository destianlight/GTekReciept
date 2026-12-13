package expo.modules.receiptscanner

import android.app.Activity
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val REQUEST_CODE = 23721

/**
 * Opens Google's document scanner (ML Kit, part of Google Play services) for one receipt.
 * The scanner finds the edges, lets the user adjust the corners, and returns a cropped,
 * straightened JPEG.
 */
class ReceiptScannerModule : Module() {
  private var pending: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("ReceiptScanner")

    /** True when Google Play services is installed and usable on this phone. */
    Function("isAvailable") {
      val context = appContext.reactContext ?: return@Function false
      GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS
    }

    /** Resolves { canceled: true } or { canceled: false, uri }. Rejects with E_UNAVAILABLE when the scanner can't run. */
    AsyncFunction("scanAsync") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("E_NO_ACTIVITY", "There is no screen to open the scanner from.", null)
        return@AsyncFunction
      }
      if (pending != null) {
        promise.reject("E_BUSY", "The scanner is already open.", null)
        return@AsyncFunction
      }

      val options = GmsDocumentScannerOptions.Builder()
        .setGalleryImportAllowed(false)
        .setPageLimit(1)
        .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
        // Filters but no ML "clean up", so faint thermal-paper text is not erased.
        .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_BASE_WITH_FILTER)
        .build()

      pending = promise
      GmsDocumentScanning.getClient(options)
        .getStartScanIntent(activity)
        .addOnSuccessListener { sender ->
          try {
            activity.startIntentSenderForResult(sender, REQUEST_CODE, null, 0, 0, 0)
          } catch (e: Exception) {
            pending = null
            promise.reject("E_UNAVAILABLE", e.message ?: "Could not open the document scanner.", e)
          }
        }
        .addOnFailureListener { e ->
          pending = null
          promise.reject("E_UNAVAILABLE", e.message ?: "The document scanner is not available on this phone.", e)
        }
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_CODE) return@OnActivityResult
      val promise = pending ?: return@OnActivityResult
      pending = null

      when (payload.resultCode) {
        Activity.RESULT_OK -> {
          val uri = GmsDocumentScanningResult.fromActivityResultIntent(payload.data)
            ?.pages
            ?.firstOrNull()
            ?.imageUri
          if (uri == null) {
            promise.reject("E_NO_IMAGE", "The scanner returned no image.", null)
          } else {
            promise.resolve(mapOf("canceled" to false, "uri" to uri.toString()))
          }
        }
        Activity.RESULT_CANCELED -> promise.resolve(mapOf("canceled" to true))
        else -> promise.reject("E_SCAN_FAILED", "The scanner could not finish the scan.", null)
      }
    }
  }
}
