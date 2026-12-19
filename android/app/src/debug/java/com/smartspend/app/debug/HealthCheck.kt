package com.smartspend.app.debug

import android.util.Log
import com.smartspend.app.AppStartupTask
import java.net.HttpURLConnection
import javax.inject.Inject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

sealed interface HealthResult {
    data object Ok : HealthResult

    /** Never carries a response body: only the status code, or the class of the exception. */
    data class Failure(val statusCode: Int? = null, val exceptionClass: String? = null) : HealthResult
}

fun HealthResult.logLine(): String = when (this) {
    HealthResult.Ok -> "health OK"
    is HealthResult.Failure -> "health FAILED status=$statusCode exception=$exceptionClass"
}

class HealthChecker @Inject constructor(private val api: HealthApi) {
    suspend fun check(): HealthResult = try {
        val code = api.getHealth().code()
        if (code == HttpURLConnection.HTTP_OK) HealthResult.Ok else HealthResult.Failure(statusCode = code)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        HealthResult.Failure(exceptionClass = e.javaClass.name)
    }
}

/** Calls GET /api/v1/health once at debug app start and writes the result to logcat only. */
class HealthStartupTask @Inject constructor(private val checker: HealthChecker) : AppStartupTask {
    override fun run() {
        CoroutineScope(SupervisorJob() + Dispatchers.IO).launch { Log.i(TAG, checker.check().logLine()) }
    }

    private companion object {
        const val TAG = "SmartSpendHealth"
    }
}
