package com.smartspend.app.ui.transactions

import com.smartspend.app.HebrewLocale
import java.math.BigDecimal
import java.text.NumberFormat
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

private val dateFormat = DateTimeFormatter.ofLocalizedDate(FormatStyle.SHORT).withLocale(HebrewLocale.locale)

fun formatDate(date: String): String = LocalDate.parse(date).format(dateFormat)

/** The absolute value in shekels: money in is marked by a label, never by a sign (AC-08.33). */
fun formatShekels(amountMinor: Long): String =
    NumberFormat.getCurrencyInstance(HebrewLocale.locale).format(absoluteMajor(amountMinor))

/** The absolute value followed by the ISO code, isolated left to right so the two keep their order in RTL text. */
fun formatForeign(amountMinor: Long, currency: String): String {
    val number = NumberFormat.getNumberInstance(HebrewLocale.locale).apply {
        minimumFractionDigits = MINOR_DIGITS
        maximumFractionDigits = MINOR_DIGITS
    }
    return "\u2066${number.format(absoluteMajor(amountMinor))} $currency\u2069"
}

private fun absoluteMajor(amountMinor: Long): BigDecimal = BigDecimal.valueOf(amountMinor, MINOR_DIGITS).abs()

private const val MINOR_DIGITS = 2
