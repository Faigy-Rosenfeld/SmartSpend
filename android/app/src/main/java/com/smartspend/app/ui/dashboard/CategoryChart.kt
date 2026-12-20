package com.smartspend.app.ui.dashboard

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.patrykandpatrick.vico.compose.cartesian.CartesianChartHost
import com.patrykandpatrick.vico.compose.cartesian.axis.HorizontalAxis
import com.patrykandpatrick.vico.compose.cartesian.axis.VerticalAxis
import com.patrykandpatrick.vico.compose.cartesian.data.CartesianChartModelProducer
import com.patrykandpatrick.vico.compose.cartesian.data.CartesianValueFormatter
import com.patrykandpatrick.vico.compose.cartesian.data.columnModel
import com.patrykandpatrick.vico.compose.cartesian.layer.ColumnCartesianLayer
import com.patrykandpatrick.vico.compose.cartesian.layer.rememberColumnCartesianLayer
import com.patrykandpatrick.vico.compose.cartesian.rememberCartesianChart
import com.patrykandpatrick.vico.compose.common.Fill
import com.patrykandpatrick.vico.compose.common.component.rememberLineComponent

/** One column per category in the given order, all in one theme color (per-category colors belong to S1-18). */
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
    val column = rememberLineComponent(fill = Fill(MaterialTheme.colorScheme.primary), thickness = 16.dp)
    Box(modifier.fillMaxWidth().height(240.dp).semantics { contentDescription = description }) {
        CartesianChartHost(
            chart = rememberCartesianChart(
                rememberColumnCartesianLayer(ColumnCartesianLayer.ColumnProvider.series(column)),
                startAxis = VerticalAxis.rememberStart(),
                bottomAxis = HorizontalAxis.rememberBottom(valueFormatter = labels),
            ),
            modelProducer = modelProducer,
        )
    }
}

/** The axis label of a row; a credit row (negative amount) is marked like in the lists (AC-04.20). */
internal fun chartAxisLabel(row: CategoryRow, creditLabel: String): String =
    if (row.amount.credit) "${row.label} $creditLabel" else row.label

private const val MINOR_PER_UNIT = 100.0
