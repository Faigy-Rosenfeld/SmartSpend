package com.smartspend.app.debug

import okhttp3.logging.HttpLoggingInterceptor

object DebugHttpLogging {
    /** Request and response headers only, never a body; Authorization and Cookie values are redacted (AC-09.8). */
    fun interceptor(logger: HttpLoggingInterceptor.Logger): HttpLoggingInterceptor =
        HttpLoggingInterceptor(logger).apply {
            level = HttpLoggingInterceptor.Level.HEADERS
            redactHeader("Authorization")
            redactHeader("Cookie")
            redactHeader("Set-Cookie")
        }
}
