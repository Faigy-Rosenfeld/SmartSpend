package com.smartspend.app.ui.transactions

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.smartspend.app.R
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.api.model.Transaction
import com.smartspend.app.ui.AppCard
import com.smartspend.app.ui.CARD_SHAPE
import com.smartspend.app.ui.ScreenWithBackBar
import com.smartspend.app.ui.auth.LinkButton
import com.smartspend.app.ui.auth.LoadingIndicator
import com.smartspend.app.ui.auth.MessageText
import com.smartspend.app.ui.auth.ScreenTitle
import com.smartspend.app.ui.categories.CategoryNames
import com.smartspend.app.ui.categories.SwatchFill
import com.smartspend.app.ui.imports.DescribedText
import com.smartspend.app.ui.imports.described
import java.time.YearMonth

@Composable
fun TransactionsScreen(onBack: () -> Unit, viewModel: TransactionsViewModel = hiltViewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val correction by viewModel.correction.collectAsStateWithLifecycle()
    TransactionsContent(
        state,
        correction,
        CorrectionActions(
            onOpen = viewModel::openCorrection,
            onChoose = viewModel::correct,
            onClose = viewModel::closeCorrection,
            onDismissMessage = viewModel::dismissMessage,
            onDelete = viewModel::delete,
        ),
        onLoadMore = viewModel::loadMore,
        onMonth = viewModel::filterByMonth,
        onCategory = viewModel::filterByCategory,
        onBack = onBack,
    )
}

/** The footer item loads the next page when the user scrolls to the end of the list (AC-08.2). */
@Composable
fun TransactionsContent(
    state: TransactionsState,
    correction: CorrectionState,
    actions: CorrectionActions,
    onLoadMore: () -> Unit,
    onMonth: (YearMonth?) -> Unit,
    onCategory: (String?) -> Unit,
    onBack: () -> Unit,
) {
    val resources = LocalResources.current
    val names = remember(state.categories) { CategoryNames(state.categories) { resources.getString(it) } }
    val colors = remember(state.categories) { state.categories.associate { it.id to it.color } }
    val listState = rememberLazyListState()
    val selected = correction.selected
    BackHandler(enabled = selected != null, onBack = actions.onClose)
    ScreenWithBackBar(if (selected == null) onBack else actions.onClose) {
        if (selected == null) {
            TransactionsBody(state, names, colors, listState, actions.onOpen, onLoadMore, onMonth, onCategory)
        } else {
            TransactionCorrection(
                selected,
                state.categories,
                names,
                colors,
                correction.sending,
                correction.deleting,
                actions.onChoose,
                actions.onDelete,
            )
        }
    }
    CorrectionMessage(correction.message, actions.onDismissMessage)
}

@Composable
private fun TransactionsBody(
    state: TransactionsState,
    names: CategoryNames,
    colors: Map<String, CategoryColor?>,
    listState: LazyListState,
    onOpen: (Transaction) -> Unit,
    onLoadMore: () -> Unit,
    onMonth: (YearMonth?) -> Unit,
    onCategory: (String?) -> Unit,
) {
    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 24.dp, vertical = 16.dp)) {
        ScreenTitle(stringResource(R.string.transactions_title))
        TransactionFilters(state, names, onMonth, onCategory)
        LazyColumn(
            state = listState,
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.weight(1f),
        ) {
            items(state.items, key = { it.id }) {
                TransactionRow(it, names.label(it.categoryId), colors[it.categoryId], onClick = { onOpen(it) })
            }
            item {
                if (state.error != null) {
                    MessageText(state.error, isError = true)
                    LinkButton(stringResource(R.string.retry_button), enabled = true, onClick = onLoadMore)
                } else if (state.loading) {
                    LoadingIndicator()
                } else if (!state.loaded || state.nextCursor != null) {
                    LaunchedEffect(state.nextCursor, state.items.size) { onLoadMore() }
                } else if (state.items.isEmpty()) {
                    DescribedText(stringResource(R.string.transactions_empty))
                }
            }
        }
    }
}

/** With [onClick], tapping the row opens its correction. */
@Composable
internal fun TransactionRow(
    transaction: Transaction,
    category: String,
    color: CategoryColor?,
    onClick: (() -> Unit)? = null,
) {
    val date = formatDate(transaction.transactionDate)
    val shekels = formatShekels(transaction.amountMinor)
    val amount =
        if (transaction.amountMinor > 0) "$shekels ${stringResource(R.string.dashboard_credit)}" else shekels
    val foreign = transaction.originalAmountMinor?.let { minor ->
        transaction.originalCurrency?.let { formatForeign(minor, it) }
    }
    val summary =
        stringResource(R.string.transaction_row_description, date, transaction.description, amount, category)
    val description =
        if (foreign == null) summary else stringResource(R.string.transaction_foreign_description, summary, foreign)
    val action = stringResource(R.string.correction_title)
    val tap = if (onClick == null) {
        Modifier
    } else {
        Modifier.clip(CARD_SHAPE).clickable(onClickLabel = action, onClick = onClick)
    }
    AppCard(modifier = tap.described(description)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = transaction.description,
                    style = MaterialTheme.typography.bodyLarge.copy(textDirection = TextDirection.Content),
                )
                Text(text = date, style = MaterialTheme.typography.bodySmall)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    SwatchFill(color, size = 12.dp)
                    Text(text = category, style = MaterialTheme.typography.bodyMedium)
                }
            }
            Column(horizontalAlignment = Alignment.End) {
                Text(text = amount, style = MaterialTheme.typography.titleMedium)
                foreign?.let { Text(text = it, style = MaterialTheme.typography.bodySmall) }
            }
        }
    }
}
