package com.smartspend.app.ui.transactions

import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.hasScrollToIndexAction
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
import com.smartspend.app.transactions.TransactionsFilter
import com.smartspend.app.transactions.TransactionsFixtures.json
import com.smartspend.app.transactions.TransactionsFixtures.transaction
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.dashboard.hebrewLabel
import com.smartspend.app.ui.theme.SmartSpendTheme
import java.time.YearMonth
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Hebrew RTL Compose tests of the transactions list (AC-08.6, .17, .32, .33, .34). */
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

    private fun string(id: Int, vararg args: Any) = composeRule.activity.getString(id, *args)

    private fun show(initial: TransactionsState) {
        state = initial
        composeRule.activity.setContent {
            SmartSpendTheme {
                TransactionsContent(
                    state,
                    onLoadMore = { loads++ },
                    onMonth = { pickedMonths += it },
                    onCategory = { pickedCategories += it },
                    onBack = {},
                )
            }
        }
        composeRule.waitForIdle()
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
}
