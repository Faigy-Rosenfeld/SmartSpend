package com.smartspend.app.debug

import android.util.Log
import com.smartspend.app.AppStartupTask
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet
import okhttp3.Interceptor
import retrofit2.Retrofit

/** Debug only (src/debug): request logging and the health call. Release has neither. */
@Module
@InstallIn(SingletonComponent::class)
object DebugNetworkModule {
    @Provides
    @IntoSet
    fun loggingInterceptor(): Interceptor = DebugHttpLogging.interceptor { Log.d("SmartSpendHttp", it) }

    @Provides
    fun healthApi(retrofit: Retrofit): HealthApi = retrofit.create(HealthApi::class.java)

    @Provides
    @IntoSet
    fun healthStartupTask(task: HealthStartupTask): AppStartupTask = task
}
