package com.smartspend.app

import android.content.Context
import android.content.res.Configuration
import java.util.Locale

/** The app shows Hebrew (right to left) whatever the phone language is (ADR-0023 §5). */
object HebrewLocale {
    val locale: Locale = Locale.forLanguageTag("he-IL")

    fun wrap(base: Context): Context {
        Locale.setDefault(locale)
        val configuration = Configuration(base.resources.configuration)
        configuration.setLocale(locale)
        configuration.setLayoutDirection(locale)
        return base.createConfigurationContext(configuration)
    }
}
