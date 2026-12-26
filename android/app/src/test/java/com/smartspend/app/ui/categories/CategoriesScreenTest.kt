package com.smartspend.app.ui.categories

import android.view.View
import androidx.activity.compose.setContent
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.filterToOne
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextReplacement
import com.smartspend.app.MainActivity
import com.smartspend.app.R
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.categories.CategoriesFixtures
import com.smartspend.app.ui.BAR_ITEMS
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.home.HomeContent
import com.smartspend.app.ui.home.HomeUiState
import com.smartspend.app.ui.navigation.Routes
import com.smartspend.app.ui.theme.SmartSpendTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Hebrew RTL Compose tests of the categories list (S1-18 PR A, AC items 2 to 10). Synthetic data, no network. */
@RunWith(RobolectricTestRunner::class)
class CategoriesScreenTest {
    private val noRowActions = CategoryRowActions({ _, _ -> }, {}, {}, {})

    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    private val full = categoriesState(CategoriesFixtures.FULL_LIST)

    private fun categoriesState(list: List<com.smartspend.app.api.model.Category>): CategoriesState.Content {
        val custom = list.filter { it.kind == com.smartspend.app.api.model.CategoryKind.custom }
        return CategoriesState.Content(
            active = custom.filterNot { it.archived },
            archived = custom.filter { it.archived },
            system = list - custom.toSet(),
        )
    }

    private fun string(id: Int, vararg args: Any) = composeRule.activity.getString(id, *args)

    private fun description(id: Int) = composeRule.onNodeWithContentDescription(string(id))

    private fun show(
        state: CategoriesState,
        onRetry: () -> Unit = {},
        onBack: () -> Unit = {},
        form: CategoryForm? = null,
        onCreate: () -> Unit = {},
        onEdit: (Category) -> Unit = {},
        formActions: CategoryFormActions = CategoryFormActions({}, {}, {}, {}, {}),
        rows: CategoryRowState = CategoryRowState(),
        rowActions: CategoryRowActions = noRowActions,
    ) {
        val actions = CategoriesActions(onRetry, onBack, onCreate, onEdit, formActions, rowActions)
        composeRule.activity.setContent { SmartSpendTheme { CategoriesContent(state, form, rows, actions) } }
        composeRule.waitForIdle()
    }

    private fun top(text: String): Int {
        val order = composeRule.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.ContentDescription))
            .fetchSemanticsNodes().map { it.config[SemanticsProperties.ContentDescription].first() }
        assertTrue("missing $text", text in order)
        return order.indexOf(text)
    }

    private fun row(name: String, type: Int, color: Int, archived: Boolean = false) = string(
        if (archived) R.string.category_row_archived_description else R.string.category_row_description,
        name,
        string(type),
        string(color),
    )

    private fun hasNoLabel(node: SemanticsNode): Boolean {
        var current: SemanticsNode? = node
        while (current != null) {
            if (current.config.getOrNull(SemanticsProperties.ContentDescription) != null) return false
            current = current.parent
        }
        return true
    }

    private fun assertEveryElementIsLabelled() {
        val needsLabel = SemanticsMatcher("text, action or progress") {
            val config = it.config
            config.contains(SemanticsProperties.Text) ||
                config.contains(SemanticsActions.OnClick) ||
                config.contains(SemanticsProperties.ProgressBarRangeInfo)
        }
        val unlabelled = composeRule.onAllNodes(needsLabel).fetchSemanticsNodes().filter(::hasNoLabel)
        assertTrue("elements without a content description: ${unlabelled.map { it.config }}", unlabelled.isEmpty())
    }

    @Test
    fun loadingShowsTheIndicatorAndNoRows() {
        show(CategoriesState.Loading)
        description(R.string.loading_description).assertIsDisplayed()
        composeRule.onAllNodesWithText(string(R.string.category_type_expense)).assertCountEquals(0)
        assertEveryElementIsLabelled()
    }

    @Test
    fun theSectionsAreInOrderCustomArchiveSystemWithTypeColorAndArchivedState() {
        show(full)
        val custom = top(row("Synthetic pets", R.string.category_type_expense, R.string.category_color_teal))
        val archived = top(
            row("Synthetic old gigs", R.string.category_type_income, R.string.category_color_blue, archived = true),
        )
        val system =
            top(row(string(R.string.category_groceries), R.string.category_type_expense, R.string.category_color_green))
        assertTrue(custom < archived && archived < system)
        val titles =
            listOf(
                R.string.categories_custom_title,
                R.string.categories_archive_title,
                R.string.categories_system_title,
            )
        assertTrue(titles.map { top(string(it)) }.zipWithNext().all { (a, b) -> a < b })
        top(row(string(R.string.category_income), R.string.category_type_income, R.string.category_color_green))
        assertEquals(16, CategoriesFixtures.SYSTEM_COLORS.size)
    }

    @Test
    fun customNamesAreShownExactlyAsTypedAndACustomWithNoColorIsGrey() {
        show(full)
        top(row("חיות מחמד סינתטי", R.string.category_type_expense, R.string.category_color_grey))
        assertEquals(CategoryColor.grey.style(), null.style())
    }

    @Test
    fun theTypeIsATextLabelOnEveryRow() {
        show(full)
        composeRule.onAllNodesWithText(string(R.string.category_type_expense), useUnmergedTree = true)
            .assertCountEquals(17)
        composeRule.onAllNodesWithText(string(R.string.category_type_income), useUnmergedTree = true)
            .assertCountEquals(2)
    }

    @Test
    fun noSystemRowOffersAnyAction() {
        show(categoriesState(CategoriesFixtures.SYSTEM_ONLY_LIST))
        composeRule.onAllNodes(hasClickAction()).assertCountEquals(2)
        description(R.string.back_button).assertIsDisplayed()
        description(R.string.categories_create_button).assertIsDisplayed()
    }

    private fun option(text: String) = composeRule.onAllNodesWithContentDescription(text).filterToOne(hasClickAction())

    private fun editDescription(name: String) = string(R.string.category_edit_description, name)

    @Test
    fun theCreateButtonOpensTheFormAndIsHiddenWhileTheFormIsOpen() {
        var created = 0
        show(full, onCreate = { created++ })
        description(R.string.categories_create_button).performClick()
        assertEquals(1, created)
        assertEveryElementIsLabelled()
        show(full, form = CategoryForm())
        composeRule.onAllNodesWithContentDescription(string(R.string.categories_create_button)).assertCountEquals(0)
        description(R.string.category_form_create_title).assertIsDisplayed()
    }

    @Test
    fun everyCustomRowActiveOrArchivedHasAnEditActionWithItsNameAndSystemRowsHaveNone() {
        val edited = mutableListOf<String>()
        show(full, onEdit = { edited += it.id })
        composeRule.onAllNodes(hasClickAction()).assertCountEquals(11)
        listOf("Synthetic pets", "Synthetic old gigs", "חיות מחמד סינתטי").forEach {
            composeRule.onNodeWithContentDescription(editDescription(it)).performScrollTo().performClick()
        }
        assertEquals(
            listOf(CategoriesFixtures.ACTIVE_ID, CategoriesFixtures.ARCHIVED_ID, CategoriesFixtures.NO_COLOR_ID),
            edited,
        )
    }

    @Test
    fun theEditButtonsAreDisabledWhilePendingAndEnabledOtherwise() {
        val original = CategoriesFixtures.FULL_LIST.first { it.id == CategoriesFixtures.ACTIVE_ID }
        show(full, form = CategoryForm(editing = original, name = "New name"))
        composeRule.onNodeWithContentDescription(editDescription("Synthetic old gigs")).assertIsEnabled()
        show(full, form = CategoryForm(editing = original, name = "New name", pending = true))
        listOf("Synthetic pets", "Synthetic old gigs", "חיות מחמד סינתטי").forEach {
            composeRule.onNodeWithContentDescription(editDescription(it)).assertIsNotEnabled()
        }
    }

    private fun category(id: String) = CategoriesFixtures.FULL_LIST.first { it.id == id }

    private fun paneTitle(title: String) = composeRule.onNode(
        SemanticsMatcher.expectValue(SemanticsProperties.PaneTitle, title),
    )

    private fun rowButtons(name: String, archived: Boolean) = listOf(
        R.string.category_edit_description,
        if (archived) R.string.category_restore_description else R.string.category_archive_description,
        R.string.category_delete_description,
    ).map { string(it, name) }

    private val customRows = listOf(
        "Synthetic pets" to false,
        "Synthetic old gigs" to true,
        "חיות מחמד סינתטי" to false,
    )

    @Test
    fun activeRowsOfferArchiveArchivedRowsOfferRestoreAndBothOfferDelete() {
        val calls = mutableListOf<String>()
        val rowActions = CategoryRowActions(
            onSetArchived = { category, archived -> calls += "archived=$archived:${category.id}" },
            onDelete = { calls += "delete:${it.id}" },
            onConfirmDelete = {},
            onDismiss = {},
        )
        show(full, rowActions = rowActions)
        customRows.forEach { (name, archived) ->
            rowButtons(name, archived).forEach { composeRule.onNodeWithContentDescription(it).assertIsEnabled() }
        }
        composeRule.onNodeWithContentDescription(string(R.string.category_archive_description, "Synthetic pets"))
            .performScrollTo().performClick()
        composeRule.onNodeWithContentDescription(string(R.string.category_restore_description, "Synthetic old gigs"))
            .performScrollTo().performClick()
        composeRule.onNodeWithContentDescription(string(R.string.category_delete_description, "Synthetic pets"))
            .performScrollTo().performClick()
        composeRule.onNodeWithContentDescription(string(R.string.category_delete_description, "Synthetic old gigs"))
            .performScrollTo().performClick()
        assertEquals(
            listOf(
                "archived=true:${CategoriesFixtures.ACTIVE_ID}",
                "archived=false:${CategoriesFixtures.ARCHIVED_ID}",
                "delete:${CategoriesFixtures.ACTIVE_ID}",
                "delete:${CategoriesFixtures.ARCHIVED_ID}",
            ),
            calls,
        )
        assertEveryElementIsLabelled()
    }

    private fun assertRowButtonsDisabled() = customRows.forEach { (name, archived) ->
        rowButtons(name, archived).forEach { composeRule.onNodeWithContentDescription(it).assertIsNotEnabled() }
    }

    @Test
    fun aPendingRowActionDisablesEveryRowButtonCreateAndSave() {
        show(full, rows = CategoryRowState(pending = true))
        assertRowButtonsDisabled()
        description(R.string.categories_create_button).assertIsNotEnabled()
        show(full, form = CategoryForm(name = "x"), rows = CategoryRowState(pending = true))
        description(R.string.category_form_save).assertIsNotEnabled()
    }

    @Test
    fun aPendingSaveDisablesEveryRowButton() {
        show(full, form = CategoryForm(name = "x", pending = true))
        assertRowButtonsDisabled()
    }

    @Test
    fun theDeleteDialogNamesTheCategoryAndCallsBackForConfirmAndCancel() {
        val calls = mutableListOf<String>()
        val rowActions = CategoryRowActions({ _, _ -> }, {}, { calls += "confirm" }, { calls += "dismiss" })
        val rows = CategoryRowState(deleting = category(CategoriesFixtures.ACTIVE_ID))
        show(full, rows = rows, rowActions = rowActions)
        composeRule.onNodeWithContentDescription(string(R.string.category_delete_dialog_message, "Synthetic pets"))
            .assertIsDisplayed()
        description(R.string.category_delete_dialog_title).assertIsDisplayed()
        assertEveryElementIsLabelled()
        composeRule.onAllNodesWithContentDescription(string(R.string.category_delete_description, "Synthetic pets"))
            .filterToOne(hasAnyAncestor(isDialog())).performClick()
        description(R.string.category_form_cancel).performClick()
        assertEquals(listOf("confirm", "dismiss"), calls)
    }

    @Test
    fun theInUseDialogOffersArchiveInsteadOnlyWhenGivenACategory() {
        val calls = mutableListOf<String>()
        val rowActions = CategoryRowActions(
            onSetArchived = { category, archived -> calls += "archived=$archived:${category.id}" },
            onDelete = {},
            onConfirmDelete = {},
            onDismiss = { calls += "dismiss" },
        )
        val message = UiText(R.string.category_error_in_use)
        val active = category(CategoriesFixtures.ACTIVE_ID)
        val offered = CategoryRowState(notice = CategoryNotice(message, archiveInstead = active))
        show(full, rows = offered, rowActions = rowActions)
        description(R.string.category_error_in_use).assertIsDisplayed()
        assertEveryElementIsLabelled()
        composeRule.onAllNodesWithContentDescription(string(R.string.category_archive_description, "Synthetic pets"))
            .filterToOne(hasAnyAncestor(isDialog())).performClick()
        assertEquals(listOf("dismiss", "archived=true:${CategoriesFixtures.ACTIVE_ID}"), calls)
        show(full, rows = CategoryRowState(notice = CategoryNotice(message)), rowActions = rowActions)
        composeRule.onAllNodes(hasClickAction() and hasAnyAncestor(isDialog())).assertCountEquals(1)
        description(R.string.category_dialog_close).performClick()
        assertEquals("dismiss", calls.last())
    }

    @Test
    fun theFormAnnouncesItselfByAPaneTitleThatNamesTheEditedCategory() {
        show(full, form = CategoryForm())
        paneTitle(string(R.string.category_form_create_title)).assertExists()
        show(full, form = CategoryForm(editing = category(CategoriesFixtures.ACTIVE_ID)))
        paneTitle(editDescription("Synthetic pets")).assertExists()
        show(full, form = CategoryForm(editing = category(CategoriesFixtures.ARCHIVED_ID)))
        paneTitle(editDescription("Synthetic old gigs")).assertExists()
        show(full, form = null)
        composeRule.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.PaneTitle)).assertCountEquals(0)
    }

    @Test
    fun theFormIsBroughtIntoViewWhenEditOpensFromAScrolledPosition() {
        val form = mutableStateOf<CategoryForm?>(null)
        val formActions = CategoryFormActions({}, {}, {}, {}, {})
        val actions = CategoriesActions({}, {}, {}, {}, formActions, noRowActions)
        composeRule.activity.setContent {
            SmartSpendTheme { CategoriesContent(full, form.value, CategoryRowState(), actions) }
        }
        composeRule.waitForIdle()
        val last = row(string(R.string.category_income), R.string.category_type_income, R.string.category_color_green)
        composeRule.onNodeWithContentDescription(last).performScrollTo()
        val original = CategoriesFixtures.FULL_LIST.first { it.id == CategoriesFixtures.ACTIVE_ID }
        form.value = CategoryForm(editing = original)
        composeRule.waitForIdle()
        description(R.string.category_form_edit_title).assertIsDisplayed()
    }

    @Test
    fun theFormOffersExpenseAndIncomeOnlyAndExactlyTheTenColorsWithTheirSelectedState() {
        val original = CategoriesFixtures.FULL_LIST.first { it.id == CategoriesFixtures.ACTIVE_ID }
        show(full, form = CategoryForm(editing = original))
        description(R.string.category_form_edit_title).assertIsDisplayed()
        val selected = { text: String -> string(R.string.category_option_selected, text) }
        option(selected(string(R.string.category_type_expense))).assertExists()
        option(string(R.string.category_type_income)).assertExists()
        composeRule.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Selected)).assertCountEquals(2 + 10)
        val colors = CATEGORY_COLORS.values.map { string(R.string.category_swatch_description, string(it.name)) }
        assertEquals(10, colors.toSet().size)
        val teal = string(R.string.category_swatch_description, string(R.string.category_color_teal))
        colors.forEach { option(if (it == teal) selected(it) else it).assertExists() }
        composeRule.onAllNodesWithContentDescription("transfer", substring = true, ignoreCase = true)
            .assertCountEquals(0)
    }

    @Test
    fun theFormCallsBackForNameTypeColorSaveAndCancel() {
        val calls = mutableListOf<String>()
        val actions = CategoryFormActions(
            onName = { calls += "name:$it" },
            onType = { calls += "type:$it" },
            onColor = { calls += "color:$it" },
            onSave = { calls += "save" },
            onCancel = { calls += "cancel" },
        )
        show(full, form = CategoryForm(name = "x"), formActions = actions)
        composeRule.onNodeWithContentDescription(string(R.string.category_form_name_label)).performScrollTo()
            .performTextReplacement("y")
        option(string(R.string.category_type_income)).performScrollTo().performClick()
        option(string(R.string.category_swatch_description, string(R.string.category_color_red)))
            .performScrollTo().performClick()
        description(R.string.category_form_save).performScrollTo().performClick()
        description(R.string.category_form_cancel).performScrollTo().performClick()
        assertEquals(listOf("name:y", "type:income", "color:red", "save", "cancel"), calls)
    }

    @Test
    fun saveIsDisabledWhenAnEditChangedNothingAndWhilePendingWithAProgressIndicator() {
        val original = CategoriesFixtures.FULL_LIST.first { it.id == CategoriesFixtures.ACTIVE_ID }
        show(full, form = CategoryForm(editing = original))
        description(R.string.category_form_save).assertIsNotEnabled()
        show(full, form = CategoryForm(editing = original, name = "New name", pending = true))
        description(R.string.category_form_save).assertIsNotEnabled()
        description(R.string.category_form_cancel).assertIsNotEnabled()
        description(R.string.loading_description).assertExists()
        assertEveryElementIsLabelled()
    }

    @Test
    fun aFormErrorIsShownAndTheTypedTextIsKept() {
        show(full, form = CategoryForm(name = "Synthetic pets", error = UiText(R.string.category_error_name_taken)))
        description(R.string.category_error_name_taken).assertExists()
        composeRule.onNode(hasText("Synthetic pets") and hasSetTextAction()).assertExists()
        description(R.string.category_form_save).assertIsEnabled()
        assertEveryElementIsLabelled()
    }

    @Test
    fun noCustomCategoriesShowsTheEmptyHintAboveTheStillVisibleSystemList() {
        show(categoriesState(CategoriesFixtures.SYSTEM_ONLY_LIST))
        val hint = top(string(R.string.categories_empty_hint))
        description(R.string.categories_empty).assertIsDisplayed()
        val system = top(string(R.string.categories_system_title))
        assertTrue(hint < system)
        composeRule.onAllNodesWithText(string(R.string.categories_custom_title)).assertCountEquals(0)
    }

    @Test
    fun anErrorShowsItsMessageAndRetryCallsBack() {
        var retries = 0
        show(CategoriesState.Error(UiText(R.string.error_network)), onRetry = { retries++ })
        description(R.string.error_network).assertIsDisplayed()
        description(R.string.retry_button).performClick()
        assertEquals(1, retries)
        assertEveryElementIsLabelled()
    }

    @Test
    fun homeOffersTheCategoriesEntryAndTheBottomBarIsUnchanged() {
        var opened = 0
        composeRule.activity.setContent {
            SmartSpendTheme { HomeContent(HomeUiState(), onLogout = {}, onCategories = { opened++ }) }
        }
        composeRule.waitForIdle()
        description(R.string.categories_button).assertIsDisplayed().performClick()
        assertEquals(1, opened)
        assertEquals(listOf(Routes.HOME, Routes.DASHBOARD, Routes.IMPORT, Routes.HISTORY), BAR_ITEMS.map { it.route })
        assertEquals(setOf(Routes.HOME, Routes.DASHBOARD, Routes.HISTORY), Routes.WITH_BOTTOM_BAR)
    }

    @Test
    fun theBackArrowCallsBack() {
        var backed = 0
        show(full, onBack = { backed++ })
        description(R.string.back_button).performClick()
        assertEquals(1, backed)
    }

    @Test
    fun everyElementOfTheListScreenHasAHebrewContentDescription() {
        show(full)
        assertEveryElementIsLabelled()
    }

    @Test
    fun theScreenIsRightToLeftAndHebrew() {
        show(full)
        assertEquals(View.LAYOUT_DIRECTION_RTL, composeRule.activity.resources.configuration.layoutDirection)
        description(R.string.categories_title).assertIsDisplayed()
    }

    @Test
    @Config(qualifiers = "en-rUS")
    fun theScreenIsRightToLeftAlsoWhenThePhoneLanguageIsNotHebrew() {
        show(full)
        assertEquals("he", composeRule.activity.resources.configuration.locales[0].language)
        assertEquals(View.LAYOUT_DIRECTION_RTL, composeRule.activity.resources.configuration.layoutDirection)
        description(R.string.categories_title).assertIsDisplayed()
    }
}
