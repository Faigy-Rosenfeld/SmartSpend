package com.smartspend.app

import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.SemanticsNodeInteractionsProvider
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText

/** The app name appears twice (top bar and home content), so tests find each one through its labelled parent. */
fun SemanticsNodeInteractionsProvider.appNameUnder(description: String): SemanticsNodeInteraction =
    onNode(hasText("SmartSpend") and hasAnyAncestor(hasContentDescription(description)))
