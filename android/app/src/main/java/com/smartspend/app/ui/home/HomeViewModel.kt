package com.smartspend.app.ui.home

import androidx.annotation.StringRes
import androidx.lifecycle.ViewModel
import com.smartspend.app.R
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** What the home screen renders: the string resource of the centered text. */
data class HomeUiState(@StringRes val titleRes: Int = R.string.app_name)

@HiltViewModel
class HomeViewModel @Inject constructor() : ViewModel() {
    private val _uiState = MutableStateFlow(HomeUiState())
    val uiState: StateFlow<HomeUiState> = _uiState.asStateFlow()
}
