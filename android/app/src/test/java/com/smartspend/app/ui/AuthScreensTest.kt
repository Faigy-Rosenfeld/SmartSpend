package com.smartspend.app.ui

import android.view.View
import androidx.activity.compose.setContent
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import com.smartspend.app.MainActivity
import com.smartspend.app.R
import com.smartspend.app.ui.auth.AuthFormState
import com.smartspend.app.ui.auth.Field
import com.smartspend.app.ui.auth.FormStatus
import com.smartspend.app.ui.auth.LoginContent
import com.smartspend.app.ui.auth.RegisterContent
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.home.HomeContent
import com.smartspend.app.ui.home.HomeUiState
import com.smartspend.app.ui.theme.SmartSpendTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Hebrew Compose UI tests in RTL (ADR-0011 §Testing, ADR-0023 §5): states, labels and callbacks of the screens. */
@RunWith(RobolectricTestRunner::class)
class AuthScreensTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    private fun string(id: Int) = composeRule.activity.getString(id)

    private fun description(id: Int): SemanticsNodeInteraction = composeRule.onNodeWithContentDescription(string(id))

    private fun show(content: @androidx.compose.runtime.Composable () -> Unit) {
        composeRule.activity.setContent { SmartSpendTheme { content() } }
        composeRule.waitForIdle()
    }

    private fun login(
        form: AuthFormState = AuthFormState(),
        notice: UiText? = null,
        onLogin: (String, String) -> Unit = { _, _ -> },
        onRegister: () -> Unit = {},
    ) = show { LoginContent(form, notice, onLogin, onRegister) }

    private fun register(
        form: AuthFormState = AuthFormState(),
        onRegister: (String, String, String) -> Unit = { _, _, _ -> },
        onLogin: () -> Unit = {},
    ) = show { RegisterContent(form, onRegister, onLogin) }

    /** Every text, input and clickable element the user can reach has a Hebrew description for TalkBack. */
    private fun assertEveryElementIsDescribed() {
        val hebrew = Regex("[\\u05D0-\\u05EA]")
        val nodes = composeRule.onRoot().fetchSemanticsNode().allNodes()
        val interactive = nodes.filter {
            val config = it.config
            config.getOrNull(SemanticsProperties.Text) != null ||
                config.getOrNull(SemanticsProperties.EditableText) != null ||
                config.contains(androidx.compose.ui.semantics.SemanticsActions.OnClick)
        }
        assertTrue(interactive.isNotEmpty())
        interactive.forEach {
            val descriptions = it.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()
            assertTrue("no description on ${it.config}", descriptions.any { text -> hebrew.containsMatchIn(text) })
        }
    }

    private fun SemanticsNode.allNodes(): List<SemanticsNode> = listOf(this) + children.flatMap { it.allNodes() }

    @Test
    fun loginShowsTheTitleFieldsButtonAndLinkInHebrew() {
        login()
        description(R.string.login_title).assertIsDisplayed()
        description(R.string.email_label).assertIsDisplayed()
        description(R.string.password_label).assertIsDisplayed()
        description(R.string.show_password_label).assertIsDisplayed()
        description(R.string.login_button).assertIsDisplayed().assertIsEnabled()
        description(R.string.go_to_register).assertIsDisplayed()
        assertEveryElementIsDescribed()
    }

    @Test
    fun loginSubmitsWhatWasTypedAndTheLinkOpensRegister() {
        var sent: Pair<String, String>? = null
        var registerOpened = false
        login(onLogin = { email, password -> sent = email to password }, onRegister = { registerOpened = true })
        description(R.string.email_label).performTextInput("user@example.com")
        description(R.string.password_label).performTextInput("synthetic-passphrase")
        description(R.string.login_button).performClick()
        assertEquals("user@example.com" to "synthetic-passphrase", sent)
        description(R.string.go_to_register).performClick()
        assertTrue(registerOpened)
    }

    @Test
    fun loginShowsLoadingWithTheFieldsAndButtonDisabled() {
        login(AuthFormState(status = FormStatus.LOADING))
        description(R.string.loading_description).assertIsDisplayed()
        description(R.string.login_button).assertIsNotEnabled()
        description(R.string.email_label).assertIsNotEnabled()
        assertEveryElementIsDescribed()
    }

    @Test
    fun loginShowsTheFormErrorAndTheSessionNoticeInHebrew() {
        login(
            AuthFormState(formError = UiText(R.string.error_invalid_credentials)),
            UiText(R.string.session_expired_message),
        )
        description(R.string.error_invalid_credentials).assertIsDisplayed()
        description(R.string.session_expired_message).assertIsDisplayed()
        assertEveryElementIsDescribed()
    }

    @Test
    fun rateLimitedMessageShowsTheSeconds() {
        login(AuthFormState(formError = UiText(R.string.error_rate_limited_seconds, 42)))
        composeRule.onNodeWithContentDescription(
            composeRule.activity.getString(R.string.error_rate_limited_seconds, 42),
        )
            .assertIsDisplayed()
    }

    @Test
    fun registerShowsOneSinglePasswordFieldAndAnOptionalName() {
        register()
        description(R.string.register_title).assertIsDisplayed()
        description(R.string.email_label).assertIsDisplayed()
        description(R.string.password_label).assertIsDisplayed()
        description(R.string.display_name_label).assertIsDisplayed()
        description(R.string.register_button).assertIsDisplayed()
        description(R.string.go_to_login).assertIsDisplayed()
        assertEquals(
            1,
            composeRule.onAllNodes(hasContentDescription(string(R.string.password_label))).fetchSemanticsNodes().size,
        )
        assertEveryElementIsDescribed()
    }

    @Test
    fun registerSubmitsEmailPasswordAndName() {
        var sent: Triple<String, String, String>? = null
        register(onRegister = { email, password, name -> sent = Triple(email, password, name) })
        description(R.string.email_label).performTextInput("user@example.com")
        description(R.string.password_label).performTextInput("synthetic-passphrase")
        description(R.string.display_name_label).performTextInput("Sample")
        description(R.string.register_button).performClick()
        assertEquals(Triple("user@example.com", "synthetic-passphrase", "Sample"), sent)
    }

    @Test
    fun showHideToggleChangesItsLabel() {
        register()
        description(R.string.password_label).performTextInput("synthetic-passphrase")
        description(R.string.show_password_label).performClick()
        description(R.string.hide_password_label).assertIsDisplayed()
        description(R.string.hide_password_label).performClick()
        description(R.string.show_password_label).assertIsDisplayed()
    }

    @Test
    fun registerShowsFieldErrorsNextToTheirFieldsAndLoadingState() {
        register(
            AuthFormState(
                fieldErrors = mapOf(
                    Field.EMAIL to UiText(R.string.error_email_already_registered),
                    Field.PASSWORD to UiText(R.string.field_password_too_short),
                ),
            ),
        )
        description(R.string.error_email_already_registered).assertIsDisplayed()
        description(R.string.field_password_too_short).assertIsDisplayed()
        assertEveryElementIsDescribed()
        register(AuthFormState(status = FormStatus.LOADING))
        description(R.string.loading_description).assertIsDisplayed()
        description(R.string.register_button).assertIsNotEnabled()
    }

    @Test
    fun homePlaceholderHasALogoutButtonAndShowsLoadingWhileLoggingOut() {
        var clicks = 0
        show { HomeContent(HomeUiState(), onLogout = { clicks++ }) }
        description(R.string.signed_in_message).assertIsDisplayed()
        description(R.string.logout_button).assertIsEnabled().performClick()
        assertEquals(1, clicks)
        assertEveryElementIsDescribed()
        show { HomeContent(HomeUiState(loggingOut = true), onLogout = { clicks++ }) }
        description(R.string.loading_description).performScrollTo().assertIsDisplayed()
        description(R.string.logout_button).assertIsNotEnabled()
    }

    @Test
    @Config(qualifiers = "en")
    fun withAnEnglishPhoneTheScreensAreStillHebrewRightToLeft() {
        login()
        assertEquals(View.LAYOUT_DIRECTION_RTL, composeRule.activity.resources.configuration.layoutDirection)
        val rootWidth = composeRule.onRoot().fetchSemanticsNode().boundsInRoot.width
        assertTrue(description(R.string.login_title).fetchSemanticsNode().boundsInRoot.right > rootWidth / 2)
        assertEquals("כניסה לחשבון", string(R.string.login_title))
    }
}
