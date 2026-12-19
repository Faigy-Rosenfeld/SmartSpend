package com.smartspend.app.network

import com.smartspend.app.BuildConfig
import okhttp3.Interceptor
import okhttp3.Response

/** Adds `X-App-Version: MAJOR.MINOR.PATCH` to every request (ADR-0011, contract parameter XAppVersion). */
class AppVersionInterceptor(private val version: String = BuildConfig.VERSION_NAME) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response =
        chain.proceed(chain.request().newBuilder().header(HEADER_NAME, version).build())

    companion object {
        const val HEADER_NAME = "X-App-Version"
    }
}
