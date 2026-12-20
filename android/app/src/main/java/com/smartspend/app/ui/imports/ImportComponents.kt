package com.smartspend.app.ui.imports

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.smartspend.app.R
import com.smartspend.app.api.model.ImportDetail
import com.smartspend.app.api.model.ImportStatus

/** Every element of the flow gets a Hebrew description that TalkBack reads (card scope, Definition of Done). */
internal fun Modifier.described(text: String): Modifier = semantics(mergeDescendants = true) {
    contentDescription = text
}

@Composable
internal fun DescribedText(text: String, modifier: Modifier = Modifier, isError: Boolean = false) {
    Text(
        text = text,
        color = if (isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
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
    val modifier = Modifier.fillMaxWidth().described(label)
    if (primary) {
        Button(onClick = onClick, enabled = enabled, modifier = modifier) { Text(label) }
    } else {
        TextButton(onClick = onClick, enabled = enabled, modifier = modifier) { Text(label) }
    }
}

/** The three disjoint preview counts and the total, from the response (AC-02.19). */
@Composable
internal fun CountLines(detail: ImportDetail) {
    val counts = detail.counts
    DescribedText(stringResource(R.string.count_total, counts.totalRows))
    DescribedText(stringResource(R.string.count_accepted, counts.accepted))
    DescribedText(stringResource(R.string.count_rejected, counts.rejected))
    DescribedText(stringResource(R.string.count_duplicates, counts.duplicates))
    if (detail.status == ImportStatus.completed) DescribedText(stringResource(R.string.count_imported, counts.imported))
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
            sample.forEach {
                DescribedText(
                    stringResource(R.string.sample_row, it.transactionDate, it.description, formatIls(it.amountMinor)),
                )
            }
        }
    }
}
