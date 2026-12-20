package com.smartspend.app.auth

import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Why the user is signed out; the sign-in screen shows a Hebrew message for the last two. */
enum class SignOutReason { NONE, SESSION_EXPIRED, SERVER_LOGOUT_FAILED }

sealed interface SessionState {
    data object SignedIn : SessionState

    data class SignedOut(val reason: SignOutReason = SignOutReason.NONE) : SessionState
}

/** The one owner of "is the user signed in". A stored token means signed in; the server decides when it expires. */
@Singleton
class SessionManager @Inject constructor(private val store: SessionStore) {
    private val _state = MutableStateFlow<SessionState>(
        if (store.token() != null) SessionState.SignedIn else SessionState.SignedOut(),
    )
    val state: StateFlow<SessionState> = _state.asStateFlow()

    fun token(): String? = store.token()

    fun signIn(token: String) {
        store.save(token)
        _state.value = SessionState.SignedIn
    }

    fun signOut(reason: SignOutReason = SignOutReason.NONE) {
        store.clear()
        _state.value = SessionState.SignedOut(reason)
    }

    /** A protected call came back 401 AUTH_UNAUTHENTICATED (AC-01.12). */
    fun expire() = signOut(SignOutReason.SESSION_EXPIRED)
}
