package com.smartspend.app.network

import java.util.concurrent.TimeUnit
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import retrofit2.Retrofit

/** Builds the one API client. The version header comes first, so interceptors added after it see it. */
object ApiClientFactory {
    fun okHttpClient(extraInterceptors: Collection<Interceptor> = emptyList()): OkHttpClient {
        val builder = OkHttpClient.Builder()
            .connectTimeout(CONNECT_TIMEOUT_SECONDS, TimeUnit.SECONDS)
            .addInterceptor(AppVersionInterceptor())
            .addInterceptor(SlowAnswerInterceptor())
        extraInterceptors.forEach { builder.addInterceptor(it) }
        return builder.build()
    }

    /** Retrofit needs a base URL that ends with a slash; the build config value does not have to. */
    fun retrofit(baseUrl: String, client: OkHttpClient): Retrofit =
        Retrofit.Builder().baseUrl(baseUrl.trimEnd('/') + "/").client(client).build()

    private const val CONNECT_TIMEOUT_SECONDS = 5L
}
