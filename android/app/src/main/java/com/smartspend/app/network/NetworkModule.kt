package com.smartspend.app.network

import com.smartspend.app.AppStartupTask
import com.smartspend.app.BuildConfig
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.Multibinds
import javax.inject.Singleton
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import retrofit2.Retrofit

@Module
@InstallIn(SingletonComponent::class)
abstract class NetworkModule {
    /** Extra interceptors (debug logging) and startup tasks (debug health call); both are empty in release. */
    @Multibinds
    abstract fun extraInterceptors(): Set<Interceptor>

    @Multibinds
    abstract fun startupTasks(): Set<AppStartupTask>

    companion object {
        @Provides
        @Singleton
        fun okHttpClient(extraInterceptors: Set<@JvmSuppressWildcards Interceptor>): OkHttpClient =
            ApiClientFactory.okHttpClient(extraInterceptors)

        @Provides
        @Singleton
        fun retrofit(client: OkHttpClient): Retrofit = ApiClientFactory.retrofit(BuildConfig.BASE_URL, client)
    }
}
