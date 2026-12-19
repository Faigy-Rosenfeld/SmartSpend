package com.smartspend.app

import android.app.Application
import dagger.hilt.android.HiltAndroidApp
import javax.inject.Inject

@HiltAndroidApp
class SmartSpendApplication : Application() {
    @Inject
    lateinit var startupTasks: Set<@JvmSuppressWildcards AppStartupTask>

    override fun onCreate() {
        super.onCreate()
        startupTasks.forEach { it.run() }
    }
}
