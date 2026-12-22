package com.smartspend.app.ui.dashboard

import org.junit.Assert.assertEquals
import org.junit.Test

/** Dimensions in dp: column 48, spacing 40 (xSpacing 88), scalable padding 48, unscalable padding 48. */
class ColumnsZoomTest {
    private fun zoom(width: Float, columns: Int) = columnsZoom(width, 48f, 88f, 48f, columns)

    private fun contentWidth(zoom: Float, columns: Int) = 48f + zoom * (88f * (columns - 1) + 48f)

    @Test
    fun fourColumnsFillTheWidthExactly() = assertEquals(300f, contentWidth(zoom(300f, 4), 4), 0.001f)

    @Test
    fun threeColumnsFillTheWidthExactly() = assertEquals(300f, contentWidth(zoom(300f, 3), 3), 0.001f)

    @Test
    fun oneColumnFillsTheWidthWithoutDividingByZero() = assertEquals(300f, contentWidth(zoom(300f, 1), 1), 0.001f)

    @Test
    fun sixRowsShowExactlyFourColumns() {
        val k = visibleColumns(6)
        assertEquals(4, k)
        assertEquals(300f, contentWidth(zoom(300f, k), k), 0.001f)
    }
}
