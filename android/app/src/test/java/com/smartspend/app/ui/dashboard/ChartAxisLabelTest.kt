package com.smartspend.app.ui.dashboard

import org.junit.Assert.assertEquals
import org.junit.Test

/** The chart marks a credit row like the lists do (AC-04.20); zero and positive rows keep the plain name. */
class ChartAxisLabelTest {
    private fun row(amountMinor: Long) = CategoryRow("groceries", "name", amountMinor, creditAware(amountMinor))

    @Test
    fun aCreditRowGetsTheCreditLabel() = assertEquals("name credit", chartAxisLabel(row(-3_000), "credit"))

    @Test
    fun aZeroRowNeverGetsTheCreditLabel() = assertEquals("name", chartAxisLabel(row(0), "credit"))

    @Test
    fun aPositiveRowKeepsItsName() = assertEquals("name", chartAxisLabel(row(3_000), "credit"))
}
