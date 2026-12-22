package com.smartspend.app.ui.dashboard

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The highlighted column is the row with the greatest amountMinor, the first one on a tie. */
class HighestColumnTest {
    private fun rows(vararg amounts: Long) = amounts.map { CategoryRow("c", "name", it, creditAware(it)) }

    @Test
    fun noRowsHaveNoHighestColumn() = assertNull(highestColumnIndex(emptyList()))

    @Test
    fun aSingleRowIsTheHighest() = assertEquals(0, highestColumnIndex(rows(500)))

    @Test
    fun theGreatestAmountWins() = assertEquals(1, highestColumnIndex(rows(500, 900, 100)))

    @Test
    fun aTieGoesToTheFirstRow() = assertEquals(0, highestColumnIndex(rows(900, 900, 100)))

    @Test
    fun whenEveryRowIsACreditTheLeastNegativeWins() = assertEquals(2, highestColumnIndex(rows(-900, -500, -100)))

    @Test
    fun aCreditNeverBeatsASpendingRow() = assertEquals(1, highestColumnIndex(rows(-900, 100, -500)))
}
