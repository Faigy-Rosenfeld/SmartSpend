package com.smartspend.app.ui.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Button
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

@Composable
fun HomeScreen(
    onImport: () -> Unit,
    onHistory: () -> Unit,
    onDashboard: () -> Unit,
    viewModel: HomeViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    HomeContent(
        state,
        onLogout = viewModel::logout,
        onImport = onImport,
        onHistory = onHistory,
        onDashboard = onDashboard,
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
) {
    val description = stringResource(R.string.main_screen_description)
    val signedIn = stringResource(R.string.signed_in_message)
    val logout = stringResource(R.string.logout_button)
    val titleDescription = stringResource(R.string.app_title_description)
    val loading = stringResource(R.string.loading_description)
    val importLabel = stringResource(R.string.import_button)
    val historyLabel = stringResource(R.string.history_button)
    val dashboardLabel = stringResource(R.string.dashboard_button)
    Column(
        modifier = modifier.fillMaxSize().semantics { contentDescription = description },
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text = stringResource(state.titleRes),
            style = MaterialTheme.typography.headlineLarge,
            modifier = Modifier.semantics { contentDescription = titleDescription },
        )
        Text(text = signedIn, modifier = Modifier.semantics { contentDescription = signedIn })
        Button(onClick = onImport, modifier = Modifier.semantics { contentDescription = importLabel }) {
            Text(importLabel)
        }
        Button(onClick = onHistory, modifier = Modifier.semantics { contentDescription = historyLabel }) {
            Text(historyLabel)
        }
        Button(onClick = onDashboard, modifier = Modifier.semantics { contentDescription = dashboardLabel }) {
            Text(dashboardLabel)
        }
        Button(
            onClick = onLogout,
            enabled = !state.loggingOut,
            modifier = Modifier.semantics { contentDescription = logout },
        ) {
            Text(logout)
        }
        if (state.loggingOut) {
            CircularProgressIndicator(
                modifier = Modifier.semantics { contentDescription = loading },
            )
        }
    }
}
