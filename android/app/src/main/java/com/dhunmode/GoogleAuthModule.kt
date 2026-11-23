package com.dhunmode

import android.os.CancellationSignal
import androidx.core.content.ContextCompat
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

// "Continue with Google" via Android Credential Manager (Google's current recommended API).
// Returns a Google ID token; JS posts it to /api/auth/mobile-google. webClientId must be the
// WEB client ID from Google Cloud, not the Android one - the backend verifies against it.
class GoogleAuthModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {
  override fun getName() = "GoogleAuth"

  @ReactMethod
  fun signIn(webClientId: String, promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("no_activity", "App is not in the foreground.")
      return
    }
    // GetSignInWithGoogleOption = the explicit "Sign in with Google" flow for a button tap;
    // it also lets the user add an account if the phone has none.
    val request = GetCredentialRequest.Builder()
      .addCredentialOption(GetSignInWithGoogleOption.Builder(webClientId).build())
      .build()

    CredentialManager.create(activity).getCredentialAsync(
      activity,
      request,
      CancellationSignal(),
      ContextCompat.getMainExecutor(activity),
      object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
        override fun onResult(result: GetCredentialResponse) {
          val credential = result.credential
          if (credential is CustomCredential &&
            credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
          ) {
            try {
              promise.resolve(GoogleIdTokenCredential.createFrom(credential.data).idToken)
            } catch (e: Exception) {
              promise.reject("bad_credential", e.message, e)
            }
          } else {
            promise.reject("bad_credential", "Unexpected credential type.")
          }
        }

        override fun onError(e: GetCredentialException) {
          when (e) {
            is GetCredentialCancellationException -> promise.reject("cancelled", "Sign-in cancelled.")
            is NoCredentialException -> promise.reject("no_account", "No Google account available.")
            else -> promise.reject("google_error", e.message, e)
          }
        }
      },
    )
  }

  // Forget the chosen account on logout, so next time the account picker shows again
  // instead of silently reusing the last one.
  @ReactMethod
  fun signOut(promise: Promise) {
    CredentialManager.create(reactApplicationContext).clearCredentialStateAsync(
      ClearCredentialStateRequest(),
      CancellationSignal(),
      ContextCompat.getMainExecutor(reactApplicationContext),
      object : CredentialManagerCallback<Void?, ClearCredentialException> {
        override fun onResult(result: Void?) { promise.resolve(null) }
        override fun onError(e: ClearCredentialException) { promise.resolve(null) } // best effort
      },
    )
  }
}
