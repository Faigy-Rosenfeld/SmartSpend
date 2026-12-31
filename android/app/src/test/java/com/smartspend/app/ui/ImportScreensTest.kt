package com.smartspend.app.ui

import android.view.View
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import com.smartspend.app.MainActivity
import com.smartspend.app.R
import com.smartspend.app.api.model.RejectedRow
import com.smartspend.app.api.model.RowReason
import com.smartspend.app.imports.ImportFixtures
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.imports.DetailContent
import com.smartspend.app.ui.imports.DetailState
import com.smartspend.app.ui.imports.FlowStep
import com.smartspend.app.ui.imports.HistoryContent
import com.smartspend.app.ui.imports.HistoryState
import com.smartspend.app.ui.imports.ImportFlowActions
import com.smartspend.app.ui.imports.ImportFlowContent
import com.smartspend.app.ui.imports.ImportFlowState
import com.smartspend.app.ui.theme.SmartSpendTheme
import com.smartspend.app.ui.transactions.formatShekels
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** Hebrew RTL Compose tests of the import flow and the history screens (AC-02.18, AC-02.19, AC-02.12, AC-02.16). */
@RunWith(RobolectricTestRunner::class)
class ImportScreensTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    private fun string(id: Int, vararg args: Any) = composeRule.activity.getString(id, *args)

    private fun description(id: Int, vararg args: Any): SemanticsNodeInteraction =
        composeRule.onNodeWithContentDescription(string(id, *args))

    private fun show(content: @Composable () -> Unit) {
        composeRule.activity.setContent { SmartSpendTheme { content() } }
        composeRule.waitForIdle()
    }

    private fun flow(state: ImportFlowState, actions: ImportFlowActions = ImportFlowActions()) =
        show { ImportFlowContent(state, actions) }

    private fun preview(name: String = "installment-invalid", busy: Boolean = false) = ImportFlowState(
        step = FlowStep.PREVIEW,
        busy = busy,
        detail = ImportFixtures.detail(name),
    )

    /** Every text, input and clickable element of every window has a Hebrew description for TalkBack. */
    private fun assertEveryElementIsDescribed() {
        val hebrew = Regex("[\\u05D0-\\u05EA]")
        val nodes = composeRule.onAllNodes(isRoot()).fetchSemanticsNodes().flatMap { it.allNodes() }
        val interactive = nodes.filter {
            it.config.getOrNull(SemanticsProperties.Text)?.any { text -> text.text == "SmartSpend" } != true
        }.filter {
            it.config.getOrNull(SemanticsProperties.Text) != null ||
                it.config.getOrNull(SemanticsProperties.EditableText) != null ||
                it.config.contains(SemanticsActions.OnClick)
        }
        assertTrue(interactive.isNotEmpty())
        interactive.forEach {
            val descriptions = it.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()
            assertTrue("no description on ${it.config}", descriptions.any { text -> hebrew.containsMatchIn(text) })
        }
    }

    private fun SemanticsNode.allNodes(): List<SemanticsNode> = listOf(this) + children.flatMap { it.allNodes() }

    // AC-02.15 / AC-02.18: source step

    @Test
    fun withNoSourceTheScreenAsksToCreateOneAndOffersNoFilePickingYet() {
        var created: String? = null
        flow(ImportFlowState(sourcesLoaded = true), ImportFlowActions(onCreateSource = { created = it }))
        description(R.string.import_no_sources).assertIsDisplayed()
        description(R.string.pick_file_button).assertIsNotEnabled()
        description(R.string.select_source_first).assertIsDisplayed()
        description(R.string.source_name_label).performTextInput("  My Card  ")
        description(R.string.create_source_button).performClick()
        assertEquals("  My Card  ", created)
        assertEveryElementIsDescribed()
    }

    @Test
    fun sourcesAreShownExactlyAsTypedAndTheSelectedOneEnablesTheFilePicker() {
        val selected = mutableListOf<String>()
        var picked = 0
        val sources = listOf(
            com.smartspend.app.api.model.ImportSource(
                "a".repeat(24),
                "  My <Card> 1  ",
                com.smartspend.app.api.model.ImportSource.Provider.isracard,
                "x",
            ),
            com.smartspend.app.api.model.ImportSource(
                "b".repeat(24),
                "כרטיס שני",
                com.smartspend.app.api.model.ImportSource.Provider.isracard,
                "x",
            ),
        )
        val actions = ImportFlowActions(onSelect = { selected += it }, onPickFile = { picked++ })
        flow(ImportFlowState(sourcesLoaded = true, sources = sources, selectedSourceId = "b".repeat(24)), actions)
        description(R.string.import_source_item, "  My <Card> 1  ").performClick()
        description(R.string.import_source_item_selected, "כרטיס שני").assertIsDisplayed()
        description(R.string.pick_file_button).performScrollTo().assertIsEnabled().performClick()
        assertEquals(listOf("a".repeat(24)), selected)
        assertEquals(1, picked)
        assertEveryElementIsDescribed()
    }

    @Test
    fun errorsAndNoticesOnTheSourceStepAreHebrew() {
        flow(
            ImportFlowState(
                sourcesLoaded = true,
                error = UiText(R.string.import_error_file_too_large),
                notice = UiText(R.string.import_cancelled_notice),
            ),
        )
        description(R.string.import_error_file_too_large).assertIsDisplayed()
        description(R.string.import_cancelled_notice).assertIsDisplayed()
        assertEveryElementIsDescribed()
    }

    @Test
    fun whileACallRunsTheSourceStepShowsLoadingAndDisablesTheActions() {
        flow(ImportFlowState(sourcesLoaded = true, busy = true))
        description(R.string.loading_description).performScrollTo().assertIsDisplayed()
        description(R.string.create_source_button).assertIsNotEnabled()
        description(R.string.pick_file_button).assertIsNotEnabled()
        assertEveryElementIsDescribed()
    }

    @Test
    fun aFailedSourceLoadOffersARetry() {
        var retried = false
        flow(ImportFlowState(error = UiText(R.string.error_network)), ImportFlowActions(onRetry = { retried = true }))
        description(R.string.retry_button).performClick()
        assertTrue(retried)
    }

    @Test
    fun uploadingShowsAVisibleLoadingState() {
        flow(ImportFlowState(step = FlowStep.UPLOADING, busy = true))
        description(R.string.uploading_message).assertIsDisplayed()
        description(R.string.loading_description).assertIsDisplayed()
        assertEveryElementIsDescribed()
    }

    // AC-02.19, AC-02.12: preview, with values from a synthetic fixture's expected.json

    @Test
    fun thePreviewShowsTheFixtureCountsRangeRejectedRowAndSampleWithoutACategory() {
        val name = "installment-invalid"
        val expected = ImportFixtures.expected(name)
        flow(preview(name))
        val total = ImportFixtures.count(name, "totalRows")
        val accepted = ImportFixtures.count(name, "accepted")
        val rejected = ImportFixtures.count(name, "rejected")
        val duplicates = ImportFixtures.count(name, "duplicates")
        assertEquals(total, accepted + rejected + duplicates)
        description(R.string.count_total, total).assertIsDisplayed()
        description(R.string.count_accepted, accepted).assertIsDisplayed()
        description(R.string.count_rejected, rejected).assertIsDisplayed()
        description(R.string.count_duplicates, duplicates).assertIsDisplayed()
        description(R.string.date_range, "2000-01-03", "2000-01-08").assertIsDisplayed()
        description(R.string.rejected_row, 12, string(R.string.row_reason_invalid_installment)).performScrollTo()
            .assertIsDisplayed()
        description(R.string.sample_row, "2000-01-03", "חנות לדוגמה", formatShekels(-4_000)).assertExists()
        description(R.string.sample_row, "2000-01-08", "קפה לדוגמה", formatShekels(-2_000)).assertExists()
        assertEquals("expected.json lists two accepted rows", 2, accepted)
        assertTrue(expected.toString().contains("ROW_INVALID_INSTALLMENT"))
        assertEveryElementIsDescribed()
    }

    // AC-08.33: sample amounts follow the transactions list

    @Test
    fun aSampleRowShowsTheAbsoluteAmountWithoutASignAndLabelsOnlyMoneyInAsCredit() {
        val fixture = ImportFixtures.detail("installment-invalid")
        val row = fixture.sample.orEmpty().first()
        val sample = listOf(10_000L, -10_000L, 0L).mapIndexed { index, amountMinor ->
            row.copy(description = "Synthetic shop $index", amountMinor = amountMinor)
        }
        flow(ImportFlowState(step = FlowStep.PREVIEW, detail = fixture.copy(sample = sample)))
        val credit = string(R.string.dashboard_credit)
        val amounts = listOf("${formatShekels(10_000)} $credit", formatShekels(-10_000), formatShekels(0))
        assertEquals(listOf("100.00 ₪ $credit", "100.00 ₪", "0.00 ₪"), amounts.map { it.visible() })
        sample.zip(amounts).forEach { (shown, amount) ->
            composeRule.onNodeWithText(amount, useUnmergedTree = true).assertExists()
            description(R.string.sample_row, shown.transactionDate, shown.description, amount).assertExists()
        }
        composeRule.onAllNodesWithText(credit, substring = true, useUnmergedTree = true).assertCountEquals(1)
        assertEveryElementIsDescribed()
    }

    private fun String.visible() =
        filterNot { Character.getType(it) == Character.FORMAT.toInt() }.replace('\u00A0', ' ')

    @Test
    fun aPreviewWithNoAcceptedRowsShowsTheNoRowsStateInsteadOfADateRange() {
        val name = "normal-month-reimport"
        flow(preview(name))
        description(R.string.no_accepted_rows).assertIsDisplayed()
        description(R.string.count_duplicates, ImportFixtures.count(name, "duplicates")).assertIsDisplayed()
        description(R.string.count_accepted, 0).assertIsDisplayed()
    }

    @Test
    fun everyRejectedRowReasonHasItsHebrewMessageAndNoCellContentIsShown() {
        val reasons = RowReason.entries
        val detail = ImportFixtures.detail("installment-invalid").let {
            it.copy(
                rejectedRows = reasons.mapIndexed { index, reason -> RejectedRow(index + 20, reason) },
                counts = it.counts.copy(rejected = reasons.size),
            )
        }
        flow(ImportFlowState(step = FlowStep.PREVIEW, detail = detail))
        val labels = listOf(
            R.string.row_reason_invalid_date,
            R.string.row_reason_invalid_amount,
            R.string.row_reason_missing_field,
            R.string.row_reason_non_ils_charge,
            R.string.row_reason_invalid_installment,
        )
        labels.forEachIndexed { index, label ->
            description(R.string.rejected_row, index + 20, string(label)).assertExists()
        }
        description(R.string.rejected_truncated, 5, 5).assertDoesNotExist()
    }

    @Test
    fun withMoreRejectedRowsThanListedThePreviewSaysOnlyTheFirstRowsAreShown() {
        val detail = ImportFixtures.detail("installment-invalid").let {
            it.copy(
                rejectedRows = List(100) { index -> RejectedRow(index + 11, RowReason.ROW_INVALID_DATE) },
                counts = it.counts.copy(totalRows = 250, rejected = 248, accepted = 2),
            )
        }
        flow(ImportFlowState(step = FlowStep.PREVIEW, detail = detail))
        description(R.string.rejected_truncated, 100, 248).assertExists()
        description(R.string.rejected_row, 110, string(R.string.row_reason_invalid_date)).assertExists()
        description(R.string.rejected_row, 111, string(R.string.row_reason_invalid_date)).assertDoesNotExist()
    }

    // AC-02.2, AC-02.4, AC-02.7

    @Test
    fun confirmAndCancelAreWiredAndBothAreDisabledWhileACallIsRunning() {
        var confirmed = 0
        var cancelled = 0
        flow(preview(), ImportFlowActions(onConfirm = { confirmed++ }, onCancel = { cancelled++ }))
        description(R.string.confirm_import_button).assertIsEnabled().performClick()
        description(R.string.cancel_import_button).assertIsEnabled().performClick()
        assertEquals(1, confirmed)
        assertEquals(1, cancelled)
        flow(preview(busy = true))
        description(R.string.confirm_import_button).assertIsNotEnabled()
        description(R.string.cancel_import_button).assertIsNotEnabled()
        description(R.string.loading_description).assertIsDisplayed()
    }

    @Test
    fun confirmAndCancelStayDisplayedTogetherWithALongListWithoutScrolling() {
        val detail = ImportFixtures.detail("installment-invalid").let {
            it.copy(
                rejectedRows = List(100) { index -> RejectedRow(index + 11, RowReason.ROW_INVALID_DATE) },
                counts = it.counts.copy(totalRows = 250, rejected = 248, accepted = 2),
            )
        }
        flow(ImportFlowState(step = FlowStep.PREVIEW, detail = detail))
        description(R.string.confirm_import_button).assertIsDisplayed()
        description(R.string.cancel_import_button).assertIsDisplayed()
        description(R.string.rejected_row, 110, string(R.string.row_reason_invalid_date)).assertExists()
        assertEveryElementIsDescribed()
    }

    @Test
    @Config(qualifiers = "w640dp-h360dp-land")
    fun confirmAndCancelStayReachableInLandscapeAtDoubleFontScaleWithALongList() {
        RuntimeEnvironment.setFontScale(2f)
        val detail = ImportFixtures.detail("installment-invalid").let {
            it.copy(
                rejectedRows = List(100) { index -> RejectedRow(index + 11, RowReason.ROW_INVALID_DATE) },
                counts = it.counts.copy(totalRows = 250, rejected = 248, accepted = 2),
            )
        }
        flow(ImportFlowState(step = FlowStep.PREVIEW, detail = detail))
        description(R.string.confirm_import_button).assertIsDisplayed()
        description(R.string.cancel_import_button).assertIsDisplayed()
        description(R.string.rejected_row, 110, string(R.string.row_reason_invalid_date))
            .performScrollTo()
            .assertIsDisplayed()
        assertEveryElementIsDescribed()
    }

    @Test
    @Config(qualifiers = "w640dp-h360dp-land")
    fun aLongErrorScrollsWithTheBodyAndKeepsTheButtonsReachableInLandscapeAtDoubleFontScale() {
        RuntimeEnvironment.setFontScale(2f)
        val detail = ImportFixtures.detail("installment-invalid").let {
            it.copy(
                rejectedRows = List(100) { index -> RejectedRow(index + 11, RowReason.ROW_INVALID_DATE) },
                counts = it.counts.copy(totalRows = 250, rejected = 248, accepted = 2),
            )
        }
        flow(ImportFlowState(step = FlowStep.PREVIEW, detail = detail, error = UiText(R.string.error_network)))
        description(R.string.confirm_import_button).assertIsDisplayed()
        description(R.string.cancel_import_button).assertIsDisplayed()
        description(R.string.error_network).performScrollTo().assertIsDisplayed()
        description(R.string.rejected_row, 110, string(R.string.row_reason_invalid_date))
            .performScrollTo()
            .assertIsDisplayed()
        assertEveryElementIsDescribed()
    }

    @Test
    fun aCommitErrorIsShownOnThePreviewAndTheConfirmButtonStaysAvailableForARetry() {
        flow(preview().copy(error = UiText(R.string.error_internal)))
        description(R.string.error_internal).assertIsDisplayed()
        description(R.string.confirm_import_button).assertIsEnabled()
    }

    @Test
    fun backingOutOfThePreviewAsksToConfirmOrCancelAndNothingHappensSilently() {
        var confirmed = 0
        var cancelled = 0
        flow(preview(), ImportFlowActions(onConfirm = { confirmed++ }, onCancel = { cancelled++ }))
        composeRule.runOnUiThread { composeRule.activity.onBackPressedDispatcher.onBackPressed() }
        composeRule.waitForIdle()
        description(R.string.leave_dialog_title).assertIsDisplayed()
        assertEveryElementIsDescribed()
        assertEquals(0, confirmed + cancelled)
        description(R.string.leave_dialog_stay).performClick()
        composeRule.waitForIdle()
        description(R.string.leave_dialog_title).assertDoesNotExist()
        composeRule.runOnUiThread { composeRule.activity.onBackPressedDispatcher.onBackPressed() }
        composeRule.waitForIdle()
        composeRule.onAllNodes(androidx.compose.ui.test.hasContentDescription(string(R.string.cancel_import_button)))
            .onLast().performClick()
        assertEquals(1, cancelled)
        assertEquals(0, confirmed)
    }

    @Test
    fun theBackArrowOnThePreviewOpensTheSameLeaveDialogAndIsDisabledWhileBusy() {
        var confirmed = 0
        var cancelled = 0
        flow(preview(), ImportFlowActions(onConfirm = { confirmed++ }, onCancel = { cancelled++ }))
        description(R.string.back_button).performClick()
        composeRule.waitForIdle()
        description(R.string.leave_dialog_title).assertIsDisplayed()
        assertEquals(0, confirmed + cancelled)
        description(R.string.leave_dialog_stay).performClick()
        composeRule.waitForIdle()
        description(R.string.leave_dialog_title).assertDoesNotExist()
        flow(preview(busy = true))
        description(R.string.back_button).assertIsNotEnabled()
    }

    @Test
    fun theBackArrowOnTheSourceStepCallsCloseAndThereIsNoTextBackButton() {
        var closed = 0
        flow(ImportFlowState(sourcesLoaded = true), ImportFlowActions(onClose = { closed++ }))
        description(R.string.back_button).performClick()
        assertEquals(1, closed)
        composeRule.onAllNodesWithText(string(R.string.back_button)).assertCountEquals(0)
    }

    @Test
    fun theHistoryAndDetailBackArrowsCallBack() {
        var backed = 0
        show { HistoryContent(HistoryState(loaded = true), onOpen = {}, onLoadMore = {}, onBack = { backed++ }) }
        description(R.string.back_button).performClick()
        show { DetailContent(DetailState(), onRetry = {}, onBack = { backed++ }) }
        description(R.string.back_button).performClick()
        assertEquals(2, backed)
    }

    @Test
    fun theSummaryShowsTheImportedDuplicateAndRejectedCountsFromTheCommitResponse() {
        var another = 0
        val detail = ImportFixtures.detail("installment-invalid", status = "completed", imported = 2)
        flow(ImportFlowState(step = FlowStep.SUMMARY, detail = detail), ImportFlowActions(onStartOver = { another++ }))
        description(R.string.summary_title).assertIsDisplayed()
        description(R.string.count_imported, 2).assertIsDisplayed()
        description(R.string.count_duplicates, 0).assertIsDisplayed()
        description(R.string.count_rejected, 1).assertIsDisplayed()
        description(R.string.import_another_button).performClick()
        assertEquals(1, another)
        assertEveryElementIsDescribed()
    }

    // AC-02.16: history and detail

    private fun summary(name: String, status: String, id: String = ImportFixtures.ID) =
        com.smartspend.app.api.ApiJson.decodeFromString<com.smartspend.app.api.model.ImportSummary>(
            ImportFixtures.responseJson(name, status).toString().replace(ImportFixtures.ID, id),
        )

    @Test
    fun theHistoryListsStatusDateRangeAndCountsAndATapOpensTheDetail() {
        var opened: String? = null
        val state = HistoryState(
            items = listOf(
                summary("domestic-and-foreign", "completed", "a".repeat(24)),
                summary("normal-month-reimport", "expired", "b".repeat(24)),
            ),
            loaded = true,
        )
        show { HistoryContent(state, onOpen = { opened = it }, onLoadMore = {}, onBack = {}) }
        val completed = string(R.string.history_item_title, "2000-01-16", string(R.string.status_completed)) + ". " +
            string(R.string.date_range, "2000-01-02", "2000-01-08") + ". " +
            string(R.string.history_item_counts, 4, 4, 0, 0)
        composeRule.onNodeWithContentDescription(completed).assertIsDisplayed().performClick()
        assertEquals("a".repeat(24), opened)
        val expired = string(R.string.history_item_title, "2000-01-16", string(R.string.status_expired)) + ". " +
            string(R.string.no_accepted_rows) + ". " + string(R.string.history_item_counts, 5, 0, 0, 5)
        composeRule.onNodeWithContentDescription(expired).assertIsDisplayed()
        assertEveryElementIsDescribed()
    }

    @Test
    fun everyStatusHasAHebrewLabelInTheHistory() {
        val statuses = listOf("previewed" to R.string.status_previewed, "cancelled" to R.string.status_cancelled)
        val state = HistoryState(
            items = statuses.mapIndexed { index, it -> summary("normal-month", it.first, "$index".repeat(24)) },
            loaded = true,
        )
        show { HistoryContent(state, onOpen = {}, onLoadMore = {}, onBack = {}) }
        statuses.forEach { (_, label) ->
            composeRule.onNodeWithContentDescription(string(label), substring = true).assertExists()
        }
    }

    @Test
    fun anEmptyHistoryShowsTheEmptyState() {
        show { HistoryContent(HistoryState(loaded = true), onOpen = {}, onLoadMore = {}, onBack = {}) }
        description(R.string.history_empty).assertIsDisplayed()
        assertEveryElementIsDescribed()
    }

    @Test
    fun reachingTheEndOfTheListLoadsTheNextPageAndAnErrorOffersARetry() {
        var loads = 0
        val more = HistoryState(items = listOf(summary("normal-month", "completed")), nextCursor = "c1", loaded = true)
        show { HistoryContent(more, onOpen = {}, onLoadMore = { loads++ }, onBack = {}) }
        assertTrue("the footer asked for the next page", loads >= 1)
        val failed = more.copy(error = UiText(R.string.error_network))
        var retried = 0
        show { HistoryContent(failed, onOpen = {}, onLoadMore = { retried++ }, onBack = {}) }
        description(R.string.error_network).assertExists()
        description(R.string.retry_button).performClick()
        assertEquals(1, retried)
        show { HistoryContent(more.copy(loading = true), onOpen = {}, onLoadMore = {}, onBack = {}) }
        description(R.string.loading_description).assertExists()
    }

    @Test
    fun theDetailShowsTheSampleOnlyWhilePreviewedAndAnUnknownImportShowsItsMessage() {
        show { DetailContent(DetailState(detail = ImportFixtures.detail("domestic-and-foreign")), {}, {}) }
        description(R.string.detail_status, string(R.string.status_previewed)).assertIsDisplayed()
        description(R.string.sample_title).assertExists()
        assertEveryElementIsDescribed()
        show {
            DetailContent(DetailState(detail = ImportFixtures.detail("domestic-and-foreign", "completed", 4)), {}, {})
        }
        description(R.string.sample_title).assertDoesNotExist()
        description(R.string.count_imported, 4).assertExists()
        show { DetailContent(DetailState(error = UiText(R.string.import_error_not_found)), {}, {}) }
        description(R.string.import_error_not_found).assertIsDisplayed()
        description(R.string.retry_button).assertIsDisplayed()
    }

    // ADR-0023 §5

    @Test
    @Config(qualifiers = "en")
    fun withAnEnglishPhoneTheImportScreensAreStillHebrewRightToLeft() {
        flow(preview())
        assertEquals(View.LAYOUT_DIRECTION_RTL, composeRule.activity.resources.configuration.layoutDirection)
        val rootWidth = composeRule.onRoot().fetchSemanticsNode().boundsInRoot.width
        assertTrue(description(R.string.preview_title).fetchSemanticsNode().boundsInRoot.right > rootWidth / 2)
        assertEquals("תצוגה מקדימה", string(R.string.preview_title))
    }
}
