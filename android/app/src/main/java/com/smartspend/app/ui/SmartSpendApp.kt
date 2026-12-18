package com.smartspend.app.ui

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.navigation.NavHostController
import androidx.navigation.compose.rememberNavController
import com.smartspend.app.R
import com.smartspend.app.ui.navigation.AppNavHost
import com.smartspend.app.ui.theme.SmartSpendTheme

/** The one place where the theme, the scaffold, the top bar and the navigation host come together. */
@Composable
fun SmartSpendApp(navController: NavHostController = rememberNavController()) {
    SmartSpendTheme {
        Scaffold(topBar = { AppTopBar() }) { innerPadding ->
            AppNavHost(navController = navController, modifier = Modifier.padding(innerPadding))
        }
    }
}

/** Shows the app name only: no navigation icon, no action icons and no menu (owner decision, 2026-12-18). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AppTopBar() {
    val description = stringResource(R.string.top_bar_description)
    TopAppBar(
        title = { Text(text = stringResource(R.string.app_name)) },
        modifier = Modifier.semantics { contentDescription = description },
    )
}
