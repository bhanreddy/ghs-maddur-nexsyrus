package com.schoolims.smartqr

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import android.util.Base64
import com.google.android.play.core.integrity.IntegrityManagerFactory
import com.google.android.play.core.integrity.StandardIntegrityManager.*
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.*
import java.security.spec.ECGenParameterSpec

class SmartQrIntegrityModule : Module() {
  private val alias = "schoolims.smartqr.installation.v1"
  private var provider: StandardIntegrityTokenProvider? = null
  private fun digest(data: ByteArray) = MessageDigest.getInstance("SHA-256").digest(data)
  private fun encoded(data: ByteArray) = Base64.encodeToString(data, Base64.NO_WRAP)

  @Synchronized private fun installation(): KeyPair {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    if (!store.containsAlias(alias)) {
      KeyPairGenerator.getInstance("EC", "AndroidKeyStore").apply {
        initialize(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
          .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
          .setDigests(KeyProperties.DIGEST_SHA256).build())
        generateKeyPair()
      }
    }
    val key = store.getKey(alias, null) as PrivateKey
    val info = KeyFactory.getInstance("EC", "AndroidKeyStore").getKeySpec(key, KeyInfo::class.java)
    require(info.isInsideSecureHardware)
    return KeyPair(store.getCertificate(alias).publicKey, key)
  }
  override fun definition() = ModuleDefinition {
    Name("SmartQrIntegrity")
    AsyncFunction("prepare") { project: String, promise: Promise ->
      val key = installation()
      val id = digest(key.public.encoded).joinToString("") { "%02x".format(it) }
      if (provider != null) {
        promise.resolve(id)
      } else {
        val manager = IntegrityManagerFactory.createStandard(requireNotNull(appContext.reactContext))
        manager.prepareIntegrityToken(PrepareIntegrityTokenRequest.builder().setCloudProjectNumber(project.toLong()).build())
          .addOnSuccessListener { provider = it; promise.resolve(id) }
          .addOnFailureListener { promise.reject("UNSUPPORTED", "Play verification unavailable", null) }
      }
    }
    AsyncFunction("evidence") { id: String, body: String, enrol: Boolean, promise: Promise ->
      val key = installation()
      val bytes = body.toByteArray(Charsets.UTF_8)
      val signature = Signature.getInstance("SHA256withECDSA").run {
        initSign(key.private)
        update(bytes)
        encoded(sign())
      }
      val hash = Base64.encodeToString(digest(bytes), Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
      requireNotNull(provider).request(StandardIntegrityTokenRequest.builder().setRequestHash(hash).build())
        .addOnSuccessListener { promise.resolve(mapOf("token" to it.token(), "publicKey" to encoded(key.public.encoded), "signature" to signature)) }
        .addOnFailureListener { provider = null; promise.reject("VERIFY_FAILED", "Scan again", null) }
    }
  }
}
