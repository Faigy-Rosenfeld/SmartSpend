package com.smartspend.app.ui

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.navigation.NavHostController
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.smartspend.app.ui.navigation.AppNavHost
import com.smartspend.app.ui.navigation.Routes
import com.smartspend.app.ui.navigation.navigateFromBar
import com.smartspend.app.ui.theme.SmartSpendTheme

/** The one place where the theme, the scaffold and the navigation host come together; screens with a back arrow draw their own top bar. */
@Composable
fun SmartSpendApp(navController: NavHostController = rememberNavController()) {
    SmartSpendTheme {
        val route = navController.currentBackStackEntryAsState().value?.destination?.route
        val ownsTopBar = route in Routes.WITH_OWN_TOP_BAR
        Scaffold(
            topBar = { if (!ownsTopBar) AppTopBar() },
            bottomBar = {
                if (route in Routes.WITH_BOTTOM_BAR) {
                    AppBottomBar(route) { navController.navigateFromBar(it) }
                }
            },
        ) { innerPadding ->
            val padding = if (ownsTopBar) {
                Modifier.padding(bottom = innerPadding.calculateBottomPadding())
            } else {
                Modifier.padding(innerPadding)
            }
            AppNavHost(navController = navController, modifier = padding)
        }
    }
}
