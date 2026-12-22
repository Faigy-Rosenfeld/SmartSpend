package com.smartspend.app.ui.imports

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.smartspend.app.R
import com.smartspend.app.api.model.ImportSummary
import com.smartspend.app.ui.AppCard
import com.smartspend.app.ui.ScreenWithBackBar
import com.smartspend.app.ui.auth.AuthColumn
import com.smartspend.app.ui.auth.LinkButton
import com.smartspend.app.ui.auth.LoadingIndicator
import com.smartspend.app.ui.auth.MessageText
import com.smartspend.app.ui.auth.ScreenTitle

@Composable
fun ImportHistoryScreen(
    onBack: () -> Unit,
    onOpen: (String) -> Unit,
    viewModel: ImportHistoryViewModel = hiltViewModel(),
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    HistoryContent(state, onOpen = onOpen, onLoadMore = viewModel::loadMore, onBack = onBack)
}

/** Newest first. The footer item loads the next page when the user scrolls to the end of the list (AC-02.16). */
@Composable
fun HistoryContent(state: HistoryState, onOpen: (String) -> Unit, onLoadMore: () -> Unit, onBack: () -> Unit) {
    ScreenWithBackBar(onBack) { HistoryBody(state, onOpen, onLoadMore) }
}

@Composable
private fun HistoryBody(state: HistoryState, onOpen: (String) -> Unit, onLoadMore: () -> Unit) {
    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 24.dp, vertical = 16.dp)) {
        ScreenTitle(stringResource(R.string.history_title))
        if (state.loaded && state.items.isEmpty() && state.error == null) {
            DescribedText(stringResource(R.string.history_empty))
        }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.weight(1f)) {
            items(state.items, key = { it.id }) { HistoryItem(it, onOpen) }
            item {
                if (state.error != null) {
                    MessageText(state.error, isError = true)
                    LinkButton(stringResource(R.string.retry_button), enabled = !state.loading, onClick = onLoadMore)
                } else if (state.loading) {
                    LoadingIndicator()
                } else if (!state.loaded || state.nextCursor != null) {
                    LaunchedEffect(state.nextCursor, state.items.size) { onLoadMore() }
                }
            }
        }
    }
}

@Composable
private fun HistoryItem(item: ImportSummary, onOpen: (String) -> Unit) {
    val counts = item.counts
    val title =
        stringResource(R.string.history_item_title, item.createdAt.dateOnly(), stringResource(item.status.label()))
    val range = item.dateRange?.let { stringResource(R.string.date_range, it.from, it.to) }
        ?: stringResource(R.string.no_accepted_rows)
    val totals = stringResource(
        R.string.history_item_counts,
        counts.totalRows,
        counts.accepted,
        counts.rejected,
        counts.duplicates,
    )
    val openLabel = stringResource(R.string.history_item_open_label)
    AppCard(
        modifier = Modifier.clip(MaterialTheme.shapes.extraLarge).clickable(onClickLabel = openLabel) {
            onOpen(item.id)
        }.described("$title. $range. $totals"),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(
                text = item.createdAt.dateOnly(),
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f),
            )
            StatusBadge(stringResource(item.status.label()))
        }
        Text(text = range, style = MaterialTheme.typography.bodySmall)
        Text(text = totals, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun StatusBadge(label: String) {
    Surface(
        shape = RoundedCornerShape(percent = 50),
        color = MaterialTheme.colorScheme.secondaryContainer,
        contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
        )
    }
}

@Composable
fun ImportDetailScreen(onBack: () -> Unit, viewModel: ImportDetailViewModel = hiltViewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    DetailContent(state, onRetry = viewModel::load, onBack = onBack)
}

@Composable
fun DetailContent(state: DetailState, onRetry: () -> Unit, onBack: () -> Unit) {
    ScreenWithBackBar(onBack) { DetailBody(state, onRetry) }
}

@Composable
private fun DetailBody(state: DetailState, onRetry: () -> Unit) {
    AuthColumn(stringResource(R.string.detail_title)) {
        state.error?.let {
            MessageText(it, isError = true)
            LinkButton(stringResource(R.string.retry_button), enabled = true, onClick = onRetry)
        }
        val detail = state.detail
        if (detail == null && state.error == null) LoadingIndicator()
        if (detail != null) {
            AppCard {
                DescribedText(stringResource(R.string.detail_status, stringResource(detail.status.label())))
                DescribedText(stringResource(R.string.detail_created, detail.createdAt.dateOnly()))
            }
            ImportDetailBody(detail)
        }
    }
}
