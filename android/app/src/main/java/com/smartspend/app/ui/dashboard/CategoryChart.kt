package com.smartspend.app.ui.dashboard

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.patrykandpatrick.vico.compose.cartesian.CartesianChartHost
import com.patrykandpatrick.vico.compose.cartesian.Zoom
import com.patrykandpatrick.vico.compose.cartesian.axis.HorizontalAxis
import com.patrykandpatrick.vico.compose.cartesian.axis.VerticalAxis
import com.patrykandpatrick.vico.compose.cartesian.axis.rememberAxisLabelComponent
import com.patrykandpatrick.vico.compose.cartesian.data.CartesianChartModelProducer
import com.patrykandpatrick.vico.compose.cartesian.data.CartesianValueFormatter
import com.patrykandpatrick.vico.compose.cartesian.data.ColumnCartesianLayerModel
import com.patrykandpatrick.vico.compose.cartesian.data.columnModel
import com.patrykandpatrick.vico.compose.cartesian.layer.CartesianLayerPadding
import com.patrykandpatrick.vico.compose.cartesian.layer.ColumnCartesianLayer
import com.patrykandpatrick.vico.compose.cartesian.layer.rememberColumnCartesianLayer
import com.patrykandpatrick.vico.compose.cartesian.rememberCartesianChart
import com.patrykandpatrick.vico.compose.cartesian.rememberVicoZoomState
import com.patrykandpatrick.vico.compose.common.Fill
import com.patrykandpatrick.vico.compose.common.component.LineComponent
import com.patrykandpatrick.vico.compose.common.component.rememberLineComponent
import com.patrykandpatrick.vico.compose.common.data.ExtraStore
import com.smartspend.app.ui.theme.AppTheme
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale

/** One column per category in the given order; the highest one uses the primary chart tone, the others the second tone (ADR-0028 §3). */
@Composable
internal fun CategoryChart(
    rows: List<CategoryRow>,
    description: String,
    creditLabel: String,
    modifier: Modifier = Modifier,
) {
    val modelProducer = remember { CartesianChartModelProducer() }
    LaunchedEffect(rows) {
        modelProducer.runTransaction { columnModel { series(rows.map { it.amountMinor / MINOR_PER_UNIT }) } }
    }
    val labels = remember(rows, creditLabel) {
        CartesianValueFormatter { _, x, _ ->
            rows.getOrNull(x.toInt())?.let { chartAxisLabel(it, creditLabel) }.orEmpty()
        }
    }
    val ticks = remember { CartesianValueFormatter { _, value, _ -> chartAxisTick(value) } }
    val highest = remember(rows) { highestColumnIndex(rows) }
    val topColumn = rememberLineComponent(
        fill = Fill(AppTheme.colors.chartTop),
        thickness = COLUMN_THICKNESS,
        shape = COLUMN_SHAPE,
    )
    val otherColumn = rememberLineComponent(
        fill = Fill(AppTheme.colors.chartOther),
        thickness = COLUMN_THICKNESS,
        shape = COLUMN_SHAPE,
    )
    val columns = remember(highest, topColumn, otherColumn) { HighestColumnProvider(highest, topColumn, otherColumn) }
    val label = rememberAxisLabelComponent(
        style = TextStyle(
            color = MaterialTheme.colorScheme.onSurface,
            fontSize = LABEL_TEXT_SIZE,
            textAlign = TextAlign.Center,
        ),
        lineCount = LABEL_MAX_LINES,
        overflow = TextOverflow.Ellipsis,
    )
    Box(modifier.fillMaxWidth().height(240.dp).semantics { contentDescription = description }) {
        CartesianChartHost(
            chart = rememberCartesianChart(
                rememberColumnCartesianLayer(
                    columns,
                    columnCollectionSpacing = COLUMN_SPACING,
                ),
                layerPadding = LAYER_PADDING,
                startAxis = VerticalAxis.rememberStart(valueFormatter = ticks, guideline = null),
                bottomAxis = HorizontalAxis.rememberBottom(
                    label = label,
                    valueFormatter = labels,
                    guideline = null,
                    itemPlacer = remember { HorizontalAxis.ItemPlacer.aligned(spacing = { LABEL_SPACING }) },
                ),
            ),
            zoomState = rememberVicoZoomState(
                zoomEnabled = false,
                initialZoom = remember(rows.size) {
                    val k = visibleColumns(rows.size)
                    Zoom { _, d, b -> columnsZoom(b.width, d.unscalablePadding, d.xSpacing, d.scalablePadding, k) }
                },
            ),
            modelProducer = modelProducer,
        )
    }
}

private class HighestColumnProvider(
    private val highest: Int?,
    private val top: LineComponent,
    private val other: LineComponent,
) : ColumnCartesianLayer.ColumnProvider {
    override fun getColumn(entry: ColumnCartesianLayerModel.Entry, extraStore: ExtraStore) =
        if (entry.x.toInt() == highest) top else other

    override fun getWidestSeriesColumn(seriesKey: Any, seriesIndex: Int, extraStore: ExtraStore) = top
}

/** The row with the greatest amountMinor gets the highlighted column; the first one on a tie; null for no rows. */
internal fun highestColumnIndex(rows: List<CategoryRow>): Int? = rows.indices.maxByOrNull { rows[it].amountMinor }

/** The axis label of a row; a credit row (negative amount) is marked like in the lists (AC-04.20). */
internal fun chartAxisLabel(row: CategoryRow, creditLabel: String): String =
    if (row.amount.credit) "${row.label} $creditLabel" else row.label

/** The axis tick text with a leading minus that stays on the left under RTL (a LRM makes the number run left to right). */
internal fun chartAxisTick(value: Double): String {
    val number = if (value == 0.0) 0.0 else value
    return LRM + DecimalFormat("#.##", DecimalFormatSymbols(Locale.ROOT)).format(number)
}

/** At most this many columns fit the width at once, so each label gets room; the chart scrolls for the rest. */
internal fun visibleColumns(rowCount: Int): Int = rowCount.coerceIn(1, MAX_VISIBLE_COLUMNS)

/** The zoom that fits exactly [columns] whole columns in [width]; the scalable padding is never zero, so one column is safe. */
internal fun columnsZoom(
    width: Float,
    unscalablePadding: Float,
    xSpacing: Float,
    scalablePadding: Float,
    columns: Int,
): Float = (width - unscalablePadding) / (xSpacing * (columns - 1) + scalablePadding)

internal const val MAX_VISIBLE_COLUMNS = 4
internal const val LABEL_SPACING = 1
internal const val LABEL_MAX_LINES = 3
private const val LRM = "\u200E"
private val LABEL_TEXT_SIZE = 11.sp
private val COLUMN_THICKNESS = 32.dp
private val COLUMN_SHAPE = RoundedCornerShape(topStart = 6.dp, topEnd = 6.dp)
private val COLUMN_SPACING = 32.dp
private val LAYER_PADDING: (ExtraStore) -> CartesianLayerPadding = {
    CartesianLayerPadding(unscalableStart = COLUMN_THICKNESS / 2, unscalableEnd = COLUMN_THICKNESS / 2)
}
private const val MINOR_PER_UNIT = 100.0
