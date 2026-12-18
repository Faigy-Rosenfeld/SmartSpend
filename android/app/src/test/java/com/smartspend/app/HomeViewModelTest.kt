package com.smartspend.app

import com.smartspend.app.ui.home.HomeUiState
import com.smartspend.app.ui.home.HomeViewModel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

/** Plain JVM test: no Android and no Hilt. */
class HomeViewModelTest {
    @Test
    fun initialStateShowsTheAppName() = runTest {
        val viewModel = HomeViewModel()
        assertEquals(HomeUiState(titleRes = R.string.app_name), viewModel.uiState.first())
    }
}
