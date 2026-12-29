package com.smartspend.app.ui.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.smartspend.app.R
import com.smartspend.app.ui.AppCard
import com.smartspend.app.ui.PrimaryButton
import com.smartspend.app.ui.SecondaryButton
import com.smartspend.app.ui.auth.LinkButton
import com.smartspend.app.ui.theme.AppTheme

@Composable
fun HomeScreen(
    onImport: () -> Unit,
    onHistory: () -> Unit,
    onDashboard: () -> Unit,
    onCategories: () -> Unit,
    onTransactions: () -> Unit,
    viewModel: HomeViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    HomeContent(
        state,
        onLogout = viewModel::logout,
        onImport = onImport,
        onHistory = onHistory,
        onDashboard = onDashboard,
        onCategories = onCategories,
        onTransactions = onTransactions,
    )
}

/** Stateless: it only draws the state it is given. The signed-in placeholder until the real navigation arrives. */
@Composable
fun HomeContent(
    state: HomeUiState,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier,
    onImport: () -> Unit = {},
    onHistory: () -> Unit = {},
    onDashboard: () -> Unit = {},
    onCategories: () -> Unit = {},
    onTransactions: () -> Unit = {},
) {
    val description = stringResource(R.string.main_screen_description)
    val signedIn = stringResource(R.string.signed_in_message)
    val logout = stringResource(R.string.logout_button)
    val titleDescription = stringResource(R.string.app_title_description)
    val loading = stringResource(R.string.loading_description)
    val importLabel = stringResource(R.string.import_button)
    val historyLabel = stringResource(R.string.history_button)
    val dashboardLabel = stringResource(R.string.dashboard_button)
    val categoriesLabel = stringResource(R.string.categories_button)
    val transactionsLabel = stringResource(R.string.transactions_button)
    Column(
        modifier = modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp, 16.dp).semantics {
            contentDescription =
                description
        },
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        AppCard(main = true) {
            Text(
                text = stringResource(state.titleRes),
                style = MaterialTheme.typography.headlineLarge,
                modifier = Modifier.semantics { contentDescription = titleDescription },
            )
            Text(
                text = signedIn,
                color = AppTheme.colors.onMainCardVariant,
                modifier = Modifier.semantics { contentDescription = signedIn },
            )
        }
        PrimaryButton(importLabel, onImport)
        SecondaryButton(transactionsLabel, onTransactions)
        SecondaryButton(historyLabel, onHistory)
        SecondaryButton(dashboardLabel, onDashboard)
        SecondaryButton(categoriesLabel, onCategories)
        LinkButton(logout, enabled = !state.loggingOut, onClick = onLogout)
        if (state.loggingOut) {
            CircularProgressIndicator(
                modifier = Modifier.semantics { contentDescription = loading },
            )
        }
    }
}
