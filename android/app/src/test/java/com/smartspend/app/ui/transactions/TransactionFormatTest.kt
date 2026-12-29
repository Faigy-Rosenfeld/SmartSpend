package com.smartspend.app.ui.transactions

import org.junit.Assert.assertEquals
import org.junit.Test

/** he-IL dates and amounts, without any sign (AC-08.33, ADR-0023 §5). */
class TransactionFormatTest {
    private fun String.visible() =
        filterNot { Character.getType(it) == Character.FORMAT.toInt() }.replace('\u00A0', ' ')

    @Test
    fun aShekelAmountIsTheAbsoluteValueWithTheShekelSignAfterIt() {
        assertEquals("100.00 ₪", formatShekels(10_000).visible())
        assertEquals("100.00 ₪", formatShekels(-10_000).visible())
        assertEquals("0.00 ₪", formatShekels(0).visible())
        assertEquals("1,234,567.05 ₪", formatShekels(-123_456_705).visible())
    }

    @Test
    fun aForeignAmountIsTheAbsoluteValueWithItsCurrencyCode() {
        assertEquals("25.50 USD", formatForeign(-2_550, "USD").visible())
        assertEquals("25.50 EUR", formatForeign(2_550, "EUR").visible())
    }

    @Test
    fun aDateIsShownDayFirst() {
        assertEquals("5.1.2000", formatDate("2000-01-05"))
    }
}
