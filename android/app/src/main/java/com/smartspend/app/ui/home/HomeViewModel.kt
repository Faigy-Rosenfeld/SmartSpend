package com.smartspend.app.ui.home

import androidx.annotation.StringRes
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartspend.app.R
import com.smartspend.app.auth.AuthRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** What the signed-in placeholder screen renders: the centered title and whether a logout is in progress. */
data class HomeUiState(@StringRes val titleRes: Int = R.string.app_name, val loggingOut: Boolean = false)

@HiltViewModel
class HomeViewModel @Inject constructor(private val repository: AuthRepository) : ViewModel() {
    private val _uiState = MutableStateFlow(HomeUiState())
    val uiState: StateFlow<HomeUiState> = _uiState.asStateFlow()

    /** Ends with the session cleared (the navigation host then shows the sign-in screen), whatever the server says. */
    fun logout() {
        if (_uiState.value.loggingOut) return
        _uiState.value = _uiState.value.copy(loggingOut = true)
        // NonCancellable: leaving the app mid-call must not leave the token stored.
        viewModelScope.launch { withContext(NonCancellable) { repository.logout() } }
    }
}
