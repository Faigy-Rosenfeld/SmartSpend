package com.smartspend.app.ui.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.navArgument
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.auth.SessionState
import com.smartspend.app.ui.auth.LoginScreen
import com.smartspend.app.ui.auth.RegisterScreen
import com.smartspend.app.ui.categories.CategoriesScreen
import com.smartspend.app.ui.dashboard.DashboardScreen
import com.smartspend.app.ui.home.HomeScreen
import com.smartspend.app.ui.imports.ImportDetailScreen
import com.smartspend.app.ui.imports.ImportFlowScreen
import com.smartspend.app.ui.imports.ImportHistoryScreen
import com.smartspend.app.ui.transactions.TransactionsScreen
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject

object Routes {
    const val LOGIN = "login"
    const val REGISTER = "register"
    const val HOME = "home"
    const val IMPORT = "import"
    const val HISTORY = "history"
    const val DASHBOARD = "dashboard"
    const val CATEGORIES = "categories"
    const val HISTORY_DETAIL = "history/{id}"
    const val TRANSACTIONS = "transactions"

    /** The screens that draw their own top bar with a back arrow; the others get the app-name bar from the shell. */
    val WITH_OWN_TOP_BAR = setOf(IMPORT, HISTORY, DASHBOARD, HISTORY_DETAIL, CATEGORIES, TRANSACTIONS)

    /** The only screens that show the floating bottom bar. */
    val WITH_BOTTOM_BAR = setOf(HOME, DASHBOARD, HISTORY)

    fun historyDetail(id: String) = "history/$id"
}

/** Opens a bar page on top of Home; Import opens on top of the current page. System back behaves as before. */
fun NavHostController.navigateFromBar(route: String) {
    navigate(route) {
        if (route != Routes.IMPORT) popUpTo(Routes.HOME)
        launchSingleTop = true
    }
}

/** Gives the navigation host the one session state (stored token = signed in; no call at app start). */
@HiltViewModel
class SessionViewModel @Inject constructor(val session: SessionManager) : ViewModel()

@Composable
fun AppNavHost(
    navController: NavHostController,
    modifier: Modifier = Modifier,
    sessionViewModel: SessionViewModel = hiltViewModel(),
) {
    val sessionState by sessionViewModel.session.state.collectAsStateWithLifecycle()
    val signedIn = sessionState is SessionState.SignedIn
    val start = remember { if (signedIn) Routes.HOME else Routes.LOGIN }

    // A sign-in leaves the auth screens; a logout or an expired session leaves the signed-in screen (AC-01.11/.12).
    LaunchedEffect(signedIn) {
        val current = navController.currentDestination?.route
        if (signedIn && (current == Routes.LOGIN || current == Routes.REGISTER)) {
            navController.navigate(Routes.HOME) { popUpTo(navController.graph.id) { inclusive = true } }
        } else if (!signedIn && current != null && current != Routes.LOGIN && current != Routes.REGISTER) {
            navController.navigate(Routes.LOGIN) { popUpTo(navController.graph.id) { inclusive = true } }
        }
    }

    NavHost(navController = navController, startDestination = start, modifier = modifier) {
        composable(Routes.LOGIN) { LoginScreen(onRegister = { navController.navigate(Routes.REGISTER) }) }
        composable(Routes.REGISTER) { RegisterScreen(onLogin = { navController.popBackStack() }) }
        composable(Routes.HOME) {
            HomeScreen(
                onImport = { navController.navigate(Routes.IMPORT) },
                onHistory = { navController.navigate(Routes.HISTORY) },
                onDashboard = { navController.navigate(Routes.DASHBOARD) },
                onCategories = { navController.navigate(Routes.CATEGORIES) },
                onTransactions = { navController.navigate(Routes.TRANSACTIONS) },
            )
        }
        composable(Routes.DASHBOARD) { DashboardScreen(onBack = { navController.popBackStack() }) }
        composable(Routes.CATEGORIES) { CategoriesScreen(onBack = { navController.popBackStack() }) }
        composable(Routes.TRANSACTIONS) { TransactionsScreen(onBack = { navController.popBackStack() }) }
        composable(Routes.IMPORT) { ImportFlowScreen(onClose = { navController.popBackStack() }) }
        composable(Routes.HISTORY) {
            ImportHistoryScreen(
                onBack = { navController.popBackStack() },
                onOpen = { navController.navigate(Routes.historyDetail(it)) },
            )
        }
        composable(Routes.HISTORY_DETAIL, arguments = listOf(navArgument("id") { type = NavType.StringType })) {
            ImportDetailScreen(onBack = { navController.popBackStack() })
        }
    }
}
