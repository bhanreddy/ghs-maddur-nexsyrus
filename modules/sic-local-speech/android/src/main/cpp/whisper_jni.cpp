#include <jni.h>
#include <algorithm>
#include <memory>
#include <string>
#include <vector>
#include <whisper.h>

namespace {
struct Cancellation {
    JavaVM *vm;
    jobject flag;
    jmethodID get;
};

bool is_cancelled(void *opaque) {
    auto &cancellation = *static_cast<Cancellation *>(opaque);
    JNIEnv *env = nullptr;
    const auto status = cancellation.vm->GetEnv(reinterpret_cast<void **>(&env), JNI_VERSION_1_6);
    const bool attach = status == JNI_EDETACHED;
    if (attach && cancellation.vm->AttachCurrentThread(&env, nullptr) != JNI_OK) return true;
    if (!env) return true;
    const bool cancelled = env->CallBooleanMethod(cancellation.flag, cancellation.get) == JNI_TRUE;
    if (attach) cancellation.vm->DetachCurrentThread();
    return cancelled;
}

std::string utf8(JNIEnv *env, jstring value) {
    const char *chars = env->GetStringUTFChars(value, nullptr);
    if (!chars) return {};
    std::string result(chars);
    env->ReleaseStringUTFChars(value, chars);
    return result;
}
}

extern "C" JNIEXPORT jbyteArray JNICALL
Java_com_schoolims_speech_WhisperNative_decode(JNIEnv *env, jclass, jstring path, jfloatArray pcm,
                                               jint samples, jstring locale, jint threads, jobject flag) {
    if (!path || !pcm || !locale || !flag || samples < 4000 || samples > 320000 || samples > env->GetArrayLength(pcm)) {
        return nullptr;
    }
    JavaVM *vm = nullptr;
    if (env->GetJavaVM(&vm) != JNI_OK) return nullptr;
    const auto flagClass = env->GetObjectClass(flag);
    const auto get = env->GetMethodID(flagClass, "get", "()Z");
    env->DeleteLocalRef(flagClass);
    if (!get) return nullptr;
    const auto globalFlag = env->NewGlobalRef(flag);
    if (!globalFlag) return nullptr;
    const auto releaseFlag = [env](jobject ref) { env->DeleteGlobalRef(ref); };
    const std::unique_ptr<_jobject, decltype(releaseFlag)> flagOwner(globalFlag, releaseFlag);
    Cancellation cancellation{vm, globalFlag, get};
    if (is_cancelled(&cancellation)) return nullptr;

    auto contextParams = whisper_context_default_params();
    contextParams.use_gpu = false;
    const std::string model = utf8(env, path);
    std::unique_ptr<whisper_context, decltype(&whisper_free)> context(
        whisper_init_from_file_with_params(model.c_str(), contextParams), whisper_free);
    if (!context || is_cancelled(&cancellation)) return nullptr;

    auto params = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    const std::string language = utf8(env, locale);
    params.language = language.c_str();
    params.n_threads = std::clamp(static_cast<int>(threads), 1, 4);
    params.translate = false;
    params.no_context = true;
    params.no_timestamps = true;
    params.print_realtime = false;
    params.print_progress = false;
    params.print_special = false;
    params.print_timestamps = false;
    params.temperature_inc = 0.0f;
    params.abort_callback = is_cancelled;
    params.abort_callback_user_data = &cancellation;

    std::vector<float> audio(samples);
    env->GetFloatArrayRegion(pcm, 0, samples, audio.data());
    if (env->ExceptionCheck() || whisper_full(context.get(), params, audio.data(), samples) != 0 ||
        is_cancelled(&cancellation)) return nullptr;

    std::string transcript;
    for (int segment = 0; segment < whisper_full_n_segments(context.get()); segment++) {
        if (const char *text = whisper_full_get_segment_text(context.get(), segment)) transcript += text;
    }
    const auto size = static_cast<jsize>(transcript.size());
    auto result = env->NewByteArray(size);
    if (result && size) env->SetByteArrayRegion(result, 0, size, reinterpret_cast<const jbyte *>(transcript.data()));
    return result;
}
