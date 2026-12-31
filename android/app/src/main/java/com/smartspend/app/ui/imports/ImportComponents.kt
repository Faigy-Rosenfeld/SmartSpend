package com.smartspend.app.ui.imports

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.smartspend.app.R
import com.smartspend.app.api.model.ImportDetail
import com.smartspend.app.api.model.ImportSampleRow
import com.smartspend.app.api.model.ImportStatus
import com.smartspend.app.ui.AppCard
import com.smartspend.app.ui.PrimaryButton
import com.smartspend.app.ui.SecondaryButton
import com.smartspend.app.ui.transactions.formatShekels

/** Every element of the flow gets a Hebrew description that TalkBack reads (card scope, Definition of Done). */
internal fun Modifier.described(text: String): Modifier = semantics(mergeDescendants = true) {
    contentDescription = text
}

@Composable
internal fun DescribedText(text: String, modifier: Modifier = Modifier, isError: Boolean = false) {
    Text(
        text = text,
        color = if (isError) MaterialTheme.colorScheme.error else Color.Unspecified,
        modifier = modifier.described(text),
    )
}

@Composable
internal fun SectionTitle(@StringRes title: Int) {
    val text = stringResource(title)
    Text(text = text, style = MaterialTheme.typography.titleMedium, modifier = Modifier.described(text))
}

@Composable
internal fun ActionButton(label: String, enabled: Boolean, onClick: () -> Unit, primary: Boolean = true) {
    if (primary) PrimaryButton(label, onClick, enabled) else SecondaryButton(label, onClick, enabled)
}

@Composable
internal fun DialogButton(text: String, description: String = text, onClick: () -> Unit) {
    TextButton(onClick = onClick, modifier = Modifier.described(description)) { Text(text) }
}

/** The disjoint preview counts and the total in a two-column grid, from the response (AC-02.19). */
@Composable
internal fun CountLines(detail: ImportDetail) {
    val counts = detail.counts
    CountGrid(
        buildList {
            add(R.string.count_total to counts.totalRows)
            add(R.string.count_accepted to counts.accepted)
            add(R.string.count_rejected to counts.rejected)
            add(R.string.count_duplicates to counts.duplicates)
            if (detail.status == ImportStatus.completed) add(R.string.count_imported to counts.imported)
        },
    )
}

/** Labelled figures as equal-height cards, two per row. */
@Composable
internal fun CountGrid(cells: List<Pair<Int, Int>>) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        cells.chunked(2).forEach { pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.height(IntrinsicSize.Max)) {
                pair.forEach { (label, value) ->
                    AppCard(modifier = Modifier.weight(1f).fillMaxHeight()) {
                        DescribedText(stringResource(label, value))
                    }
                }
                if (pair.size == 1) Spacer(modifier = Modifier.weight(1f))
            }
        }
    }
}

@Composable
internal fun DateRangeLine(from: String?, to: String?) {
    DescribedText(
        if (from != null &&
            to != null
        ) {
            stringResource(R.string.date_range, from, to)
        } else {
            stringResource(R.string.no_accepted_rows)
        },
    )
}

/** Counts, date range, the rejected rows (row number and reason only) and, while previewed, the sample. */
@Composable
internal fun ImportDetailBody(detail: ImportDetail) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        CountLines(detail)
        DateRangeLine(detail.dateRange?.from, detail.dateRange?.to)
        if (detail.rejectedRows.isNotEmpty()) {
            SectionTitle(R.string.rejected_title)
            if (detail.counts.rejected > detail.rejectedRows.size) {
                DescribedText(
                    stringResource(R.string.rejected_truncated, detail.rejectedRows.size, detail.counts.rejected),
                )
            }
            detail.rejectedRows.forEach {
                DescribedText(stringResource(R.string.rejected_row, it.rowNumber, stringResource(it.reason.label())))
            }
        }
        val sample = detail.sample.orEmpty()
        if (detail.status == ImportStatus.previewed && sample.isNotEmpty()) {
            SectionTitle(R.string.sample_title)
            AppCard {
                sample.forEachIndexed { index, row ->
                    if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    SampleRowItem(row)
                }
            }
        }
    }
}

@Composable
private fun SampleRowItem(row: ImportSampleRow) {
    val shekels = formatShekels(row.amountMinor)
    val amount = if (row.amountMinor > 0) "$shekels ${stringResource(R.string.dashboard_credit)}" else shekels
    val text = stringResource(R.string.sample_row, row.transactionDate, row.description, amount)
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp).described(text),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(text = row.description, style = MaterialTheme.typography.bodyLarge)
            Text(text = row.transactionDate, style = MaterialTheme.typography.bodyMedium)
        }
        Text(text = amount, style = MaterialTheme.typography.titleMedium)
    }
}
