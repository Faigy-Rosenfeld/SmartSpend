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

/** Every category keeps its label on the axis, and the value-axis ticks keep a leading minus under RTL. */
class ChartAxisPlacementTest {
    @Test
    fun everyColumnGetsALabel() = assertEquals(1, LABEL_SPACING)

    @Test
    fun aLabelMayWrapOverSeveralLines() = assertEquals(true, LABEL_MAX_LINES >= 2)

    @Test
    fun aLongListShowsAtMostFourColumnsAtOnce() = assertEquals(4, visibleColumns(8))

    @Test
    fun aShortListFitsTheWidth() = assertEquals(3, visibleColumns(3))

    @Test
    fun anEmptyListStillHasOneSlot() = assertEquals(1, visibleColumns(0))

    @Test
    fun aNegativeTickStartsWithTheMinusInsideALeftToRightRun() = assertEquals("‎-60", chartAxisTick(-60.0))

    @Test
    fun aPositiveTickIsPlain() = assertEquals("‎1300", chartAxisTick(1300.0))

    @Test
    fun aFractionKeepsTwoDecimalsAtMost() = assertEquals("‎-12.5", chartAxisTick(-12.5))

    @Test
    fun negativeZeroHasNoMinus() = assertEquals("‎0", chartAxisTick(-0.0))
}
