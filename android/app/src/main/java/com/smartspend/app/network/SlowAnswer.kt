package com.smartspend.app.network

import java.util.concurrent.TimeUnit
import okhttp3.Interceptor
import okhttp3.Response
import retrofit2.Invocation

/**
 * Marks a Retrofit call whose answer the server may need a long time for: it parses a file or writes transactions
 * before it answers (ADR-0029 §4). The app waits 60 seconds for it instead of OkHttp's default 10.
 */
@Target(AnnotationTarget.FUNCTION)
@Retention(AnnotationRetention.RUNTIME)
annotation class SlowAnswer

/** Gives the calls marked [SlowAnswer] the longer read timeout; every other call keeps the client's own. */
class SlowAnswerInterceptor : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val slow = request.tag(Invocation::class.java)?.method()?.isAnnotationPresent(SlowAnswer::class.java) == true
        val timed = if (slow) chain.withReadTimeout(READ_TIMEOUT_SECONDS, TimeUnit.SECONDS) else chain
        return timed.proceed(request)
    }

    private companion object {
        const val READ_TIMEOUT_SECONDS = 60
    }
}
