package com.smartspend.app.transactions

import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import java.time.Clock
import java.time.ZoneId
import retrofit2.Retrofit

@Module
@InstallIn(SingletonComponent::class)
object TransactionsModule {
    @Provides
    fun transactionsApi(retrofit: Retrofit): TransactionsApi = retrofit.create(TransactionsApi::class.java)

    /** Gives the current month when the server cannot: months are Israeli calendar months (AC-08.35). */
    @Provides
    fun clock(): Clock = Clock.system(ZoneId.of("Asia/Jerusalem"))
}
