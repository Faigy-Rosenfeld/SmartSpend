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
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.auth.SessionState
import com.smartspend.app.ui.auth.LoginScreen
import com.smartspend.app.ui.auth.RegisterScreen
import com.smartspend.app.ui.home.HomeScreen
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject

object Routes {
    const val LOGIN = "login"
    const val REGISTER = "register"
    const val HOME = "home"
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
        } else if (!signedIn && current == Routes.HOME) {
            navController.navigate(Routes.LOGIN) { popUpTo(navController.graph.id) { inclusive = true } }
        }
    }

    NavHost(navController = navController, startDestination = start, modifier = modifier) {
        composable(Routes.LOGIN) { LoginScreen(onRegister = { navController.navigate(Routes.REGISTER) }) }
        composable(Routes.REGISTER) { RegisterScreen(onLogin = { navController.popBackStack() }) }
        composable(Routes.HOME) { HomeScreen() }
    }
}
