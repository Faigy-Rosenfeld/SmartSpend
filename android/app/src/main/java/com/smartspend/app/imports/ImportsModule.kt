package com.smartspend.app.imports

import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import retrofit2.Retrofit

@Module
@InstallIn(SingletonComponent::class)
object ImportsModule {
    @Provides
    fun importsApi(retrofit: Retrofit): ImportsApi = retrofit.create(ImportsApi::class.java)
}
