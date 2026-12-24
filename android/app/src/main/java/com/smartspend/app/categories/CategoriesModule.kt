package com.smartspend.app.categories

import dagger.Binds
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import retrofit2.Retrofit

@Module
@InstallIn(SingletonComponent::class)
abstract class CategoriesModule {
    @Binds
    abstract fun categoriesRepository(repository: CategoriesRepositoryImpl): CategoriesRepository

    companion object {
        @Provides
        fun categoriesApi(retrofit: Retrofit): CategoriesApi = retrofit.create(CategoriesApi::class.java)
    }
}
