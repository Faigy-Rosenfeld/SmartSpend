package com.smartspend.app.ui.transactions

import android.view.KeyEvent
import android.view.MotionEvent
import androidx.activity.compose.setContent
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.LocalSaveableStateRegistry
import androidx.compose.runtime.saveable.SaveableStateRegistry
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertHasNoClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.style.ResolvedTextDirection
import com.smartspend.app.MainActivity
import com.smartspend.app.R
import com.smartspend.app.api.model.Transaction
import com.smartspend.app.categories.CategoriesFixtures
import com.smartspend.app.categories.CategoriesRepositoryImpl
import com.smartspend.app.dashboard.DashboardFixtures
import com.smartspend.app.dashboard.DashboardRepositoryImpl
import com.smartspend.app.dashboard.FakeCategoriesApi
import com.smartspend.app.dashboard.FakeDashboardApi
import com.smartspend.app.transactions.FakeTransactionsApi
import com.smartspend.app.transactions.TransactionsFilter
import com.smartspend.app.transactions.TransactionsFixtures.json
import com.smartspend.app.transactions.TransactionsFixtures.page
import com.smartspend.app.transactions.TransactionsFixtures.transaction
import com.smartspend.app.transactions.TransactionsModule
import com.smartspend.app.transactions.TransactionsRepository
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.categories.CategoryNames
import com.smartspend.app.ui.dashboard.hebrewLabel
import com.smartspend.app.ui.theme.SmartSpendTheme
import java.time.YearMonth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Hebrew RTL Compose tests of the transactions list and the delete (AC-08.6, .17, .23, .32, .33, .34). */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
class TransactionsScreenTest {
    private companion object {
        /** Room for three rows under the title and the filters. */
        const val TALL = "+h800dp"
    }

    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    private var state by mutableStateOf(TransactionsState())
    private var loads = 0
    private val pickedMonths = mutableListOf<YearMonth?>()
    private val pickedCategories = mutableListOf<String?>()

    private var correction by mutableStateOf(CorrectionState())
    private val opened = mutableListOf<Transaction>()
    private val chosen = mutableListOf<String>()
    private var closed = 0
    private var dismissed = 0
    private var left = 0
    private var deleted = 0

    private fun string(id: Int, vararg args: Any) = composeRule.activity.getString(id, *args)

    private fun show(initial: TransactionsState) {
        state = initial
        composeRule.activity.setContent { Content() }
        composeRule.waitForIdle()
    }

    @Composable
    private fun Content() {
        SmartSpendTheme {
            TransactionsContent(
                state,
                correction,
                CorrectionActions({ opened += it }, { chosen += it }, { closed++ }, { dismissed++ }, { deleted++ }),
                onLoadMore = { loads++ },
                onMonth = { pickedMonths += it },
                onCategory = { pickedCategories += it },
                onBack = { left++ },
            )
        }
    }

    private fun loaded(vararg json: String, nextCursor: String? = null) = TransactionsState(
        items = json.map(::transaction),
        categories = CategoriesFixtures.FULL_LIST,
        nextCursor = nextCursor,
        loaded = true,
    )

    private fun row(
        amountMinor: Long,
        category: String,
        description: String,
        credit: Boolean = false,
        foreign: String? = null,
    ): String {
        val shekels = formatShekels(amountMinor)
        val amount = if (credit) "$shekels ${string(R.string.dashboard_credit)}" else shekels
        val summary = string(
            R.string.transaction_row_description,
            formatDate("2000-01-05"),
            description,
            amount,
            category,
        )
        return foreign?.let { string(R.string.transaction_foreign_description, summary, it) } ?: summary
    }

    private fun node(description: String) = composeRule.onNodeWithContentDescription(description)

    @Test
    fun aRowShowsTheDateDescriptionAmountAndHebrewCategory() {
        show(loaded(json(1, amountMinor = -10_000)))
        val groceries = string(R.string.category_groceries)
        node(row(-10_000, groceries, "Synthetic shop 1")).assertIsDisplayed()
        listOf("Synthetic shop 1", formatDate("2000-01-05"), formatShekels(-10_000), groceries).forEach {
            composeRule.onNodeWithText(it, useUnmergedTree = true).assertIsDisplayed()
        }
    }

    @Test
    @Config(qualifiers = TALL)
    fun onlyMoneyInIsLabelledAndOnlyOnce() {
        show(
            loaded(
                json(1, amountMinor = 10_000, foreign = 2_500L to "USD"),
                json(2, amountMinor = -10_000),
                json(3, amountMinor = 0),
            ),
        )
        val groceries = string(R.string.category_groceries)
        val dollars = formatForeign(2_500, "USD")
        node(row(10_000, groceries, "Synthetic shop 1", credit = true, foreign = dollars)).assertIsDisplayed()
        node(row(-10_000, groceries, "Synthetic shop 2")).assertIsDisplayed()
        node(row(0, groceries, "Synthetic shop 3")).assertIsDisplayed()
        composeRule.onNodeWithText(dollars, useUnmergedTree = true).assertIsDisplayed()
        composeRule.onNodeWithText(string(R.string.dashboard_credit), substring = true, useUnmergedTree = true)
            .assertIsDisplayed()
    }

    @Test
    @Config(qualifiers = TALL)
    fun customAndArchivedCategoriesShowTheirNamesExactlyAsTyped() {
        show(
            loaded(
                json(1, categoryId = CategoriesFixtures.ACTIVE_ID),
                json(2, categoryId = CategoriesFixtures.ARCHIVED_ID),
                json(3, categoryId = CategoriesFixtures.NO_COLOR_ID),
            ),
        )
        node(row(-100, "Synthetic pets", "Synthetic shop 1")).assertIsDisplayed()
        node(row(-200, "Synthetic old gigs", "Synthetic shop 2")).assertIsDisplayed()
        node(row(-300, "חיות מחמד סינתטי", "Synthetic shop 3")).assertIsDisplayed()
    }

    private fun colorsDrawnIn(description: String): Set<Color> {
        val image = node(description).captureToImage().toPixelMap()
        return buildSet { for (x in 0 until image.width) for (y in 0 until image.height) add(image[x, y]) }
    }

    @Test
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun aRowDrawsItsCategoryColorAndGreyWhenTheCategoryHasNone() {
        show(
            loaded(
                json(1, categoryId = CategoriesFixtures.ACTIVE_ID),
                json(2, categoryId = CategoriesFixtures.NO_COLOR_ID),
            ),
        )
        val teal = Color(composeRule.activity.getColor(R.color.category_teal_light))
        val grey = Color(composeRule.activity.getColor(R.color.category_grey_light))
        val colored = colorsDrawnIn(row(-100, "Synthetic pets", "Synthetic shop 1"))
        val uncolored = colorsDrawnIn(row(-200, "חיות מחמד סינתטי", "Synthetic shop 2"))
        assertTrue(teal in colored && grey !in colored)
        assertTrue(grey in uncolored && teal !in uncolored)
    }

    @Test
    fun needsReviewDoesNotChangeARow() {
        val first = json(1, description = "Synthetic twin", amountMinor = -500, needsReview = true)
        val second = json(2, description = "Synthetic twin", amountMinor = -500, needsReview = false)
        show(loaded(first, second))
        composeRule.onAllNodesWithContentDescription(row(-500, string(R.string.category_groceries), "Synthetic twin"))
            .assertCountEquals(2)
    }

    @Test
    fun theDescriptionTakesItsDirectionFromItsOwnText() {
        show(loaded(json(1, description = "Synthetic shop."), json(2, description = "חנות סינתטית.")))
        val direction = { text: String ->
            val results = mutableListOf<TextLayoutResult>()
            composeRule.onNodeWithText(text, useUnmergedTree = true)
                .performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(results) }
            results.single().getParagraphDirection(0)
        }
        assertEquals(ResolvedTextDirection.Ltr, direction("Synthetic shop."))
        assertEquals(ResolvedTextDirection.Rtl, direction("חנות סינתטית."))
    }

    @Test
    fun theFirstLoadShowsALoadingIndicator() {
        show(TransactionsState(loading = true))
        node(string(R.string.loading_description)).assertIsDisplayed()
        assertEquals(0, loads)
    }

    @Test
    fun aLoadedEmptyListSaysThereAreNoTransactions() {
        show(loaded())
        node(string(R.string.transactions_empty)).assertIsDisplayed()
        assertEquals(0, loads)
    }

    @Test
    fun aFailedFirstLoadOffersARetry() {
        show(TransactionsState(error = UiText(R.string.error_network)))
        node(string(R.string.error_network)).assertIsDisplayed()
        composeRule.onAllNodesWithContentDescription(string(R.string.transactions_empty)).assertCountEquals(0)
        node(string(R.string.retry_button)).performClick()
        assertEquals(1, loads)
    }

    @Test
    fun aFailedNextPageShowsTheRetryAfterTheLoadedRows() {
        show(loaded(json(1), nextCursor = "c1").copy(error = UiText(R.string.error_network)))
        val first = node(row(-100, string(R.string.category_groceries), "Synthetic shop 1"))
        val retry = node(string(R.string.retry_button))
        assertTrue(first.fetchSemanticsNode().boundsInRoot.top < retry.fetchSemanticsNode().boundsInRoot.top)
        assertEquals(0, loads)
        retry.performClick()
        assertEquals(1, loads)
    }

    @Test
    fun theNextPageIsRequestedOnlyWhenTheEndIsReached() {
        val items: Array<String> = Array(30) { json(it + 1) }
        show(loaded(*items, nextCursor = "c1"))
        assertEquals(0, loads)
        composeRule.onNode(hasScrollToIndexAction()).performScrollToIndex(items.size)
        composeRule.waitForIdle()
        assertEquals(1, loads)
    }

    @Test
    fun theListIsRightToLeftAndTheBackArrowAndTitleAreDescribed() {
        val items: List<Transaction> = listOf(transaction(json(1, amountMinor = -100)))
        show(loaded().copy(items = items))
        node(string(R.string.transactions_title)).assertIsDisplayed()
        node(string(R.string.back_button)).assertIsDisplayed()
        val description = composeRule.onNodeWithText("Synthetic shop 1", useUnmergedTree = true)
        val amount = composeRule.onNodeWithText(formatShekels(-100), useUnmergedTree = true)
        assertTrue(amount.fetchSemanticsNode().boundsInRoot.right < description.fetchSemanticsNode().boundsInRoot.left)
    }

    private fun monthButton(value: String) = node(string(R.string.transactions_month_filter, value))

    private fun categoryButton(value: String) = node(string(R.string.transactions_category_filter, value))

    private fun selected(value: String) = node(string(R.string.category_option_selected, value))

    private val filterable =
        loaded().copy(months = listOf(YearMonth.of(2000, 2), YearMonth.of(2000, 1)))

    @Test
    fun theMonthChoiceListsAllMonthsFirstAndThenTheMonths() {
        show(filterable)
        val all = string(R.string.transactions_all_months)
        monthButton(all).performClick()
        val february = YearMonth.of(2000, 2).hebrewLabel()
        val january = YearMonth.of(2000, 1).hebrewLabel()
        val tops = listOf(selected(all), node(february), node(january))
            .map { it.fetchSemanticsNode().positionInRoot.y }
        assertEquals(tops.sorted(), tops)
        node(january).performClick()
        assertEquals(listOf<YearMonth?>(YearMonth.of(2000, 1)), pickedMonths)
        node(january).assertDoesNotExist()
    }

    @Test
    fun aChosenMonthIsShownAndAllMonthsRemovesIt() {
        show(filterable.copy(filter = TransactionsFilter(month = YearMonth.of(2000, 1))))
        monthButton(YearMonth.of(2000, 1).hebrewLabel()).performClick()
        selected(YearMonth.of(2000, 1).hebrewLabel()).assertIsDisplayed()
        node(string(R.string.transactions_all_months)).performClick()
        assertEquals(listOf<YearMonth?>(null), pickedMonths)
    }

    private fun pickCategory(label: String) {
        categoryButton(string(R.string.transactions_all_categories)).performClick()
        node(label).performScrollTo().performClick()
    }

    @Test
    fun theCategoryChoiceOffersSystemCustomArchivedAndUncategorized() {
        show(filterable)
        pickCategory(string(R.string.category_groceries))
        pickCategory("Synthetic pets")
        pickCategory(string(R.string.transactions_filter_archived, "Synthetic old gigs"))
        pickCategory(string(R.string.category_uncategorized))
        assertEquals(
            listOf<String?>("groceries", CategoriesFixtures.ACTIVE_ID, CategoriesFixtures.ARCHIVED_ID, "uncategorized"),
            pickedCategories,
        )
    }

    @Test
    fun aChosenArchivedCategoryKeepsItsMarkAndAnEmptyResultSaysThereAreNoTransactions() {
        show(filterable.copy(filter = TransactionsFilter(categoryId = CategoriesFixtures.ARCHIVED_ID)))
        categoryButton(string(R.string.transactions_filter_archived, "Synthetic old gigs")).assertIsDisplayed()
        node(string(R.string.transactions_empty)).assertIsDisplayed()
    }

    @Test
    fun theMonthFilterSitsOnTheRightOfTheCategoryFilter() {
        show(filterable)
        val month = monthButton(string(R.string.transactions_all_months)).fetchSemanticsNode().boundsInRoot
        val category = categoryButton(string(R.string.transactions_all_categories)).fetchSemanticsNode().boundsInRoot
        assertTrue(category.right <= month.left)
    }

    @Test
    fun aChosenMonthOutsideTheOptionsStaysOnItsButton() {
        show(filterable.copy(filter = TransactionsFilter(month = YearMonth.of(1999, 12))))
        monthButton(YearMonth.of(1999, 12).hebrewLabel()).assertIsDisplayed()
    }

    private val groceriesRow get() = row(-100, string(R.string.category_groceries), "Synthetic shop 1")

    @Test
    fun aRowOpensItsCorrectionAndTalkBackNamesTheAction() {
        show(loaded(json(1)))
        val node = node(groceriesRow).assertHasClickAction()
        assertEquals(
            string(R.string.correction_title),
            node.fetchSemanticsNode().config[SemanticsActions.OnClick].label,
        )
        node.performClick()
        assertEquals(listOf(state.items.single()), opened)
    }

    private fun showCorrection(categoryId: String = "groceries", sending: Boolean = false) {
        correction = CorrectionState(transaction(json(1, categoryId = categoryId)), sending)
        show(loaded(json(1, categoryId = categoryId)))
    }

    private fun option(name: String) = node(name).performScrollTo()

    @Test
    fun thePickerOffersEverySystemAndActiveCustomCategoryAndNoArchivedOne() {
        showCorrection()
        val offered = CategoriesFixtures.SYSTEM_COLORS.keys.filter { it != "groceries" }
            .map { string(CategoryNames.SYSTEM_NAMES.getValue(it)) } +
            listOf("Synthetic pets", "חיות מחמד סינתטי")
        offered.forEach { option(it).assertIsDisplayed().assertIsEnabled().assertIsNotSelected() }
        option(string(R.string.category_option_selected, string(R.string.category_groceries))).assertIsSelected()
        composeRule.onAllNodesWithContentDescription("Synthetic old gigs", substring = true).assertCountEquals(0)
        composeRule.onAllNodes(isSelectable()).assertCountEquals(offered.size + 1)
    }

    @Test
    fun aChoiceIsReportedWithItsCategoryId() {
        showCorrection()
        option(string(R.string.category_uncategorized)).performClick()
        option("Synthetic pets").performClick()
        assertEquals(listOf("uncategorized", CategoriesFixtures.ACTIVE_ID), chosen)
    }

    @Test
    fun theCorrectionShowsTheTransactionWithNothingElseToEditAndNoUndo() {
        showCorrection(CategoriesFixtures.ARCHIVED_ID)
        node(row(-100, "Synthetic old gigs", "Synthetic shop 1")).assertIsDisplayed().assertHasNoClickAction()
        node(string(R.string.correction_title)).assertIsDisplayed()
        node(string(R.string.correction_choose_title)).assertIsDisplayed()
        composeRule.onAllNodes(hasSetTextAction()).assertCountEquals(0)
        composeRule.onAllNodes(hasClickAction() and !isSelectable()).assertCountEquals(2)
    }

    @Test
    fun whileACorrectionIsSentTheChoicesAreDisabledAndItIsAnnounced() {
        showCorrection(sending = true)
        node(string(R.string.loading_description)).assertIsDisplayed()
        option("Synthetic pets").assertIsNotEnabled()
    }

    @Test
    fun theBackArrowAndSystemBackCloseTheCorrectionAndNotTheScreen() {
        showCorrection()
        node(string(R.string.back_button)).performClick()
        composeRule.runOnUiThread { composeRule.activity.onBackPressedDispatcher.onBackPressed() }
        assertEquals(2, closed)
        assertEquals(0, left)
    }

    private fun deleteButton() = option(string(R.string.transaction_delete_button))

    private fun dialogText() = node("למחוק את העסקה? אי אפשר לבטל. ייבוא חוזר של אותו קובץ לאותו מקור לא יחזיר אותה.")

    @Test
    fun theDeleteButtonSitsBelowEveryCategoryAndOnlyOpensTheConfirmation() {
        showCorrection()
        dialogText().assertDoesNotExist()
        val button = deleteButton().assertIsDisplayed().assertIsEnabled()
        val lastOption = node("חיות מחמד סינתטי").fetchSemanticsNode()
        assertTrue(button.fetchSemanticsNode().positionInRoot.y >= lastOption.positionInRoot.y + lastOption.size.height)
        button.performClick()
        dialogText().assertIsDisplayed()
        node(string(R.string.category_delete_button)).assertIsDisplayed()
        node(string(R.string.category_form_cancel)).assertIsDisplayed()
        assertEquals(0, deleted)
    }

    @Test
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun theDeleteButtonUsesTheThemeErrorColor() {
        showCorrection()
        deleteButton()
        assertTrue(lightColorScheme().error in colorsDrawnIn(string(R.string.transaction_delete_button)))
    }

    @Test
    fun confirmingTheDialogReportsOneDelete() {
        showCorrection()
        deleteButton().performClick()
        node(string(R.string.category_delete_button)).performClick()
        dialogText().assertDoesNotExist()
        assertEquals(1, deleted)
    }

    @Test
    fun aDeleteDialogSavedByADeadProcessDoesNotOpenOnTheNextTransaction() {
        var registry = SaveableStateRegistry(null) { true }
        var alive by mutableStateOf(true)
        state = loaded(json(1), json(2))
        correction = CorrectionState(transaction(json(1)))
        composeRule.activity.setContent {
            if (alive) CompositionLocalProvider(LocalSaveableStateRegistry provides registry) { Content() }
        }
        deleteButton().performClick()
        dialogText().assertIsDisplayed()

        val saved = composeRule.runOnIdle { registry.performSave() }
        alive = false
        composeRule.waitForIdle()
        registry = SaveableStateRegistry(saved) { true }
        correction = CorrectionState()
        alive = true
        composeRule.waitForIdle()
        correction = CorrectionState(transaction(json(2)))

        deleteButton().assertIsDisplayed()
        dialogText().assertDoesNotExist()
        assertEquals(0, deleted)
    }

    private fun cancellingDeletesNothing(cancel: () -> Unit) {
        showCorrection()
        deleteButton().performClick()
        cancel()
        composeRule.waitForIdle()
        dialogText().assertDoesNotExist()
        deleteButton().assertIsDisplayed()
        assertEquals(0, deleted)
        assertEquals(0, closed)
    }

    @Test
    fun theCancelButtonDeletesNothing() =
        cancellingDeletesNothing { node(string(R.string.category_form_cancel)).performClick() }

    /** The root view of the dialog's own window, which gets the system back and the taps outside it. */
    private fun dialogWindow() = (dialogText().fetchSemanticsNode().root as ViewRootForTest).view.rootView

    @Test
    fun systemBackOnTheDialogDeletesNothingAndStaysOnTheTransaction() = cancellingDeletesNothing {
        val window = dialogWindow()
        composeRule.runOnUiThread {
            listOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP).forEach { action ->
                window.dispatchKeyEvent(KeyEvent(action, KeyEvent.KEYCODE_BACK))
            }
        }
    }

    @Test
    fun aTapOutsideTheDialogDeletesNothing() = cancellingDeletesNothing {
        val window = dialogWindow()
        composeRule.runOnUiThread {
            listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP).forEach { action ->
                val event = MotionEvent.obtain(0, 0, action, -1f, -1f, 0)
                window.dispatchTouchEvent(event)
                event.recycle()
            }
        }
    }

    @Test
    fun aCreditAndATransferCanBeDeletedToo() {
        correction = CorrectionState(transaction(json(1, amountMinor = 10_000, categoryId = "transfers")))
        show(loaded())
        deleteButton().assertIsDisplayed().assertIsEnabled()
    }

    @Test
    fun whileADeleteIsSentItLoadsInPlaceOfTheButtonAndNoCategoryCanBeChosen() {
        correction = CorrectionState(transaction(json(1)), sending = true, deleting = true)
        show(loaded(json(1)))
        option(string(R.string.loading_description)).assertIsDisplayed()
        composeRule.onAllNodesWithContentDescription(string(R.string.transaction_delete_button)).assertCountEquals(0)
        option("Synthetic pets").assertIsNotEnabled()
    }

    @Test
    fun whileACorrectionIsSentTheDeleteButtonIsDisabled() {
        showCorrection(sending = true)
        deleteButton().assertIsNotEnabled()
    }

    /** The real view model on fakes, with the first row open. */
    private fun withDeletingScreen(block: (FakeTransactionsApi) -> Unit) {
        Dispatchers.setMain(UnconfinedTestDispatcher())
        try {
            val transactions = FakeTransactionsApi()
            val viewModel = viewModel(transactions)
            composeRule.activity.setContent { SmartSpendTheme { TransactionsScreen(onBack = {}, viewModel) } }
            node(groceriesRow).performClick()
            block(transactions)
        } finally {
            Dispatchers.resetMain()
        }
    }

    private fun confirmDelete() {
        deleteButton().performClick()
        node(string(R.string.category_delete_button)).performClick()
        composeRule.waitForIdle()
    }

    @Test
    fun aConfirmedDeleteReturnsToTheListWithoutTheRow() = withDeletingScreen { transactions ->
        transactions.on(204, "")
        transactions.on(200, page(emptyList()))
        confirmDelete()
        node(string(R.string.transactions_title)).assertIsDisplayed()
        node(string(R.string.transactions_empty)).assertIsDisplayed()
        composeRule.onAllNodesWithContentDescription(groceriesRow).assertCountEquals(0)
    }

    @Test
    fun aFailedDeleteSaysWhyInHebrewAndKeepsTheTransaction() = withDeletingScreen { transactions ->
        transactions.onIoError()
        confirmDelete()
        node(string(R.string.error_network)).assertIsDisplayed()
        node(string(R.string.category_dialog_close)).performClick()
        node(groceriesRow).assertExists()
        deleteButton().assertIsEnabled()
    }

    private fun viewModel(transactions: FakeTransactionsApi): TransactionsViewModel {
        val categories = FakeCategoriesApi().apply { on(200, CategoriesFixtures.FULL) }
        transactions.on(200, page(listOf(json(1))))
        val dashboard = FakeDashboardApi().apply { repeat(2) { on(200, DashboardFixtures.DASHBOARD) } }
        return TransactionsViewModel(
            TransactionsRepository(transactions),
            CategoriesRepositoryImpl(categories),
            DashboardRepositoryImpl(dashboard, categories),
            TransactionsModule.clock(),
        )
    }

    @Test
    fun theOutcomeIsShownInADialogOnTheListToo() {
        correction = CorrectionState(message = UiText(R.string.correction_future_imports))
        show(loaded(json(1)))
        node("בייבואים הבאים, עסקאות מבית העסק הזה יקבלו את הקטגוריה שבחרתם.").assertIsDisplayed()
        node(string(R.string.category_dialog_close)).performClick()
        assertEquals(1, dismissed)
    }

    @Test
    fun choosingACategoryUpdatesTheRowOnReturnWithoutLoadingTheListAgain() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
        try {
            val transactions = FakeTransactionsApi()
            val viewModel = viewModel(transactions)
            composeRule.activity.setContent { SmartSpendTheme { TransactionsScreen(onBack = {}, viewModel) } }
            node(groceriesRow).performClick()
            transactions.on(200, json(1, categoryId = "health"))
            option(string(R.string.category_health)).performClick()
            node(string(R.string.correction_future_imports)).assertIsDisplayed()
            node(string(R.string.category_dialog_close)).performClick()
            node(string(R.string.back_button)).performClick()
            node(row(-100, string(R.string.category_health), "Synthetic shop 1")).assertIsDisplayed()
            assertEquals(1, transactions.requests.size)
        } finally {
            Dispatchers.resetMain()
        }
    }
}
