package com.smartspend.app.ui.dashboard

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.smartspend.app.R
import com.smartspend.app.ui.AppCard
import com.smartspend.app.ui.ScreenWithBackBar
import com.smartspend.app.ui.auth.LinkButton
import com.smartspend.app.ui.auth.LoadingIndicator
import com.smartspend.app.ui.auth.MessageText
import com.smartspend.app.ui.categories.CategoryNames
import com.smartspend.app.ui.imports.DescribedText
import com.smartspend.app.ui.imports.described
import com.smartspend.app.ui.theme.AppTheme

@Composable
fun DashboardScreen(onBack: () -> Unit, viewModel: DashboardViewModel = hiltViewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    DashboardContent(
        state,
        onPrevious = viewModel::previous,
        onNext = viewModel::next,
        onRetry = viewModel::retry,
        onBack = onBack,
    )
}

/** Stateless: it draws the state it is given. Figures are the API's; the app only sorts and formats them. */
@Composable
fun DashboardContent(
    state: DashboardState,
    onPrevious: () -> Unit,
    onNext: () -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit,
) {
    ScreenWithBackBar(onBack) { DashboardBody(state, onPrevious, onNext, onRetry) }
}

@Composable
private fun DashboardBody(state: DashboardState, onPrevious: () -> Unit, onNext: () -> Unit, onRetry: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        val title = stringResource(R.string.dashboard_title)
        Text(text = title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.described(title))
        when (state) {
            is DashboardState.Loading -> {
                state.month?.let { MonthHeader(MonthNav(it, canPrevious = false, canNext = false), onPrevious, onNext) }
                LoadingIndicator()
            }
            is DashboardState.Error -> {
                state.nav?.let { MonthHeader(it, onPrevious, onNext) }
                MessageText(state.message, isError = true)
                LinkButton(stringResource(R.string.retry_button), enabled = true, onClick = onRetry)
            }
            is DashboardState.Empty -> {
                MonthHeader(state.nav, onPrevious, onNext)
                DescribedText(stringResource(R.string.dashboard_empty))
            }
            is DashboardState.Content -> {
                MonthHeader(state.nav, onPrevious, onNext)
                MonthBody(state)
            }
        }
    }
}

@Composable
private fun MonthHeader(nav: MonthNav, onPrevious: () -> Unit, onNext: () -> Unit) {
    val label = nav.month.hebrewLabel()
    val previous = stringResource(R.string.dashboard_previous_month)
    val next = stringResource(R.string.dashboard_next_month)
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(percent = 50),
        color = MaterialTheme.colorScheme.secondaryContainer,
        contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            TextButton(onClick = onPrevious, enabled = nav.canPrevious, modifier = Modifier.described(previous)) {
                Text(PREVIOUS_ARROW)
            }
            Text(text = label, style = MaterialTheme.typography.titleMedium, modifier = Modifier.described(label))
            TextButton(onClick = onNext, enabled = nav.canNext, modifier = Modifier.described(next)) {
                Text(NEXT_ARROW)
            }
        }
    }
}

@Composable
private fun MonthBody(state: DashboardState.Content) {
    val resources = LocalResources.current
    val figures = remember(state.month, state.categories) {
        state.month.toFigures(CategoryNames(state.categories) { resources.getString(it) })
    }
    val credit = stringResource(R.string.dashboard_credit)
    Totals(figures, credit)
    if (figures.spending.isNotEmpty()) {
        AppCard {
            CategoryChart(figures.spending, stringResource(R.string.dashboard_chart_description), credit)
        }
    }
    CategorySection(R.string.dashboard_spending_title, figures.spending, credit)
    CategorySection(R.string.dashboard_income_title, figures.income, credit)
}

@Composable
private fun Totals(figures: MonthFigures, credit: String) {
    val expenses = "${stringResource(R.string.dashboard_total_expenses)}: ${figures.totalExpenses.display(credit)}"
    AppCard(main = true, modifier = Modifier.described(expenses)) {
        Text(
            stringResource(R.string.dashboard_total_expenses),
            style = MaterialTheme.typography.titleMedium,
            color = AppTheme.colors.onMainCardVariant,
        )
        Text(figures.totalExpenses.display(credit), style = MaterialTheme.typography.displaySmall)
    }
    SideBySideOrStacked(gap = 12.dp) {
        TotalCard(R.string.dashboard_total_income, figures.totalIncome)
        TotalCard(R.string.dashboard_net_cash_flow, figures.netCashFlow)
    }
}

@Composable
private fun TotalCard(label: Int, value: String) {
    val name = stringResource(label)
    AppCard(modifier = Modifier.described("$name: $value")) {
        Text(name, style = MaterialTheme.typography.titleMedium)
        Text(value, style = MaterialTheme.typography.titleLarge)
    }
}

/** Two cards share a row only when each one's single-line text fits its half; otherwise they stack. */
@Composable
private fun SideBySideOrStacked(gap: Dp, content: @Composable () -> Unit) {
    Layout(content = content) { measurables, constraints ->
        val gapPx = gap.roundToPx()
        val half = (constraints.maxWidth - gapPx) / 2
        val fits = measurables.all { it.maxIntrinsicWidth(Constraints.Infinity) <= half }
        if (fits) {
            val height = measurables.maxOf { it.minIntrinsicHeight(half) }
            val placeables = measurables.map { it.measure(Constraints.fixed(half, height)) }
            layout(constraints.maxWidth, height) {
                placeables.forEachIndexed { i, p -> p.placeRelative(i * (half + gapPx), 0) }
            }
        } else {
            val placeables = measurables.map { it.measure(constraints) }
            val total = placeables.sumOf { it.height } + gapPx * (placeables.size - 1)
            layout(constraints.maxWidth, total) {
                var y = 0
                placeables.forEach { p -> p.placeRelative(0, y).also { y += p.height + gapPx } }
            }
        }
    }
}

@Composable
private fun CategorySection(title: Int, rows: List<CategoryRow>, credit: String) {
    if (rows.isEmpty()) return
    val text = stringResource(title)
    AppCard {
        Text(text = text, style = MaterialTheme.typography.titleMedium, modifier = Modifier.described(text))
        rows.forEachIndexed { index, row ->
            if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Line(row.label, row.amount.display(credit))
        }
    }
}

@Composable
private fun Line(label: String, amount: String) = Row(
    modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp).described("$label: $amount"),
    horizontalArrangement = Arrangement.SpaceBetween,
) {
    Text(text = label, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
    Text(text = amount, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Bold)
}

private fun AmountText.display(creditLabel: String) = if (credit) "$text $creditLabel" else text

/** In the right-to-left row the previous month is on the right, so it points right and the next month points left. */
private const val PREVIOUS_ARROW = "\u2192"
private const val NEXT_ARROW = "\u2190"
